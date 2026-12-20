import { useEffect, useMemo, useState } from "react";
import ComparisonView from "./components/ComparisonView.jsx";
import DatasetSelector from "./components/DatasetSelector.jsx";
import ImageViewer from "./components/ImageViewer.jsx";
import TechniqueInfo from "./components/TechniqueInfo.jsx";
import { datasets } from "./data/datasets.js";
import { enhanceImage, measureImage } from "./lib/enhanceImage.js";

function parseSampleManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || !manifest.datasets) {
    throw new Error("The sample manifest has an invalid structure.");
  }

  return Object.fromEntries(datasets.map((dataset) => {
    const samples = manifest.datasets[dataset.id]?.samples;
    if (!Array.isArray(samples)) {
      throw new Error(`The sample manifest is missing entries for ${dataset.name}.`);
    }

    return [
      dataset.id,
      samples.map((sample) => {
        const requiredStrings = ["id", "name", "original", "enhanced", "profileId", "source"];
        for (const key of requiredStrings) {
          if (typeof sample[key] !== "string" || !sample[key]) {
            throw new Error(`A ${dataset.name} sample is missing its ${key}.`);
          }
        }
        if (!dataset.profiles.some((profile) => profile.id === sample.profileId)) {
          throw new Error(`Sample ${sample.name} references an unknown enhancement profile.`);
        }
        if (sample.observation !== undefined && typeof sample.observation !== "string") {
          throw new Error(`Sample ${sample.name} has an invalid observation.`);
        }
        if (sample.sourcePath !== undefined && typeof sample.sourcePath !== "string") {
          throw new Error(`Sample ${sample.name} has an invalid source path.`);
        }

        return {
          name: sample.name,
          src: sample.original,
          enhancedSrc: sample.enhanced,
          profileId: sample.profileId,
          observation: sample.observation ?? "",
          source: sample.source,
          sourcePath: sample.sourcePath ?? "",
        };
      }),
    ];
  }));
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, src: reader.result });
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

async function processImageWithProfile(image, profile) {
  if (image.enhancedSrc && image.profileId === profile.id) {
    const [original, enhanced] = await Promise.all([
      measureImage(image.src),
      measureImage(image.enhancedSrc),
    ]);
    return {
      src: image.enhancedSrc,
      originalMetrics: original.metrics,
      enhancedMetrics: enhanced.metrics,
      width: original.width,
      height: original.height,
    };
  }

  return enhanceImage(image.src, profile);
}

function getAlternateProfile(dataset, profileId) {
  return dataset.profiles.find((item) => item.id !== profileId) ?? dataset.profiles[0];
}

export default function App() {
  const [datasetId, setDatasetId] = useState(datasets[0].id);
  const [imagesByDataset, setImagesByDataset] = useState({});
  const [isSampleLoading, setIsSampleLoading] = useState(true);
  const [selectedIndexes, setSelectedIndexes] = useState({});
  const [isProfileCompareEnabled, setIsProfileCompareEnabled] = useState(false);
  const [compareProfileIds, setCompareProfileIds] = useState(() =>
    Object.fromEntries(datasets.map((dataset) => [
      dataset.id,
      getAlternateProfile(dataset, dataset.defaultProfile).id,
    ])),
  );
  const [profilesByDataset, setProfilesByDataset] = useState(() =>
    Object.fromEntries(datasets.map((dataset) => [dataset.id, dataset.defaultProfile])),
  );
  const [result, setResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [alternateResult, setAlternateResult] = useState(null);
  const [isAlternateLoading, setIsAlternateLoading] = useState(false);
  const [error, setError] = useState("");

  const dataset = datasets.find((item) => item.id === datasetId);
  const images = imagesByDataset[datasetId] ?? [];
  const selectedIndex = selectedIndexes[datasetId] ?? 0;
  const image = images[selectedIndex];
  const profile = useMemo(
    () => dataset.profiles.find((item) => item.id === profilesByDataset[datasetId]) ?? dataset.profiles[0],
    [dataset, datasetId, profilesByDataset],
  );
  const compareProfile = useMemo(() => {
    const selected = dataset.profiles.find(
      (item) => item.id === compareProfileIds[datasetId] && item.id !== profile.id,
    );
    return selected ?? getAlternateProfile(dataset, profile.id);
  }, [compareProfileIds, dataset, datasetId, profile]);
  const metrics = result ? {
    original: result.originalMetrics,
    enhanced: result.enhancedMetrics,
  } : null;

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}data/manifest.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load sample manifest (${response.status}).`);
        return response.json();
      })
      .then((manifest) => {
        const sampleImages = parseSampleManifest(manifest);
        if (!cancelled) setImagesByDataset(sampleImages);
      })
      .catch((manifestError) => {
        if (!cancelled) setError(manifestError.message);
      })
      .finally(() => {
        if (!cancelled) setIsSampleLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!image) {
      setResult(null);
      setIsLoading(false);
      return undefined;
    }

    let cancelled = false;
    setResult(null);
    setError("");
    setIsLoading(true);
    processImageWithProfile(image, profile)
      .then((enhanced) => {
        if (!cancelled) setResult(enhanced);
      })
      .catch((processingError) => {
        if (!cancelled) setError(processingError.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [image, profile]);

  useEffect(() => {
    if (!isProfileCompareEnabled || !image) {
      setAlternateResult(null);
      setIsAlternateLoading(false);
      return undefined;
    }

    let cancelled = false;
    setAlternateResult(null);
    setIsAlternateLoading(true);
    processImageWithProfile(image, compareProfile)
      .then((enhanced) => {
        if (!cancelled) setAlternateResult(enhanced);
      })
      .catch((processingError) => {
        if (!cancelled) setError(processingError.message);
      })
      .finally(() => {
        if (!cancelled) setIsAlternateLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [compareProfile, image, isProfileCompareEnabled]);

  async function handleUpload(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;

    setError("");
    try {
      const loaded = await Promise.all(files.map(readFile));
      setImagesByDataset((current) => ({
        ...current,
        [datasetId]: [...(current[datasetId] ?? []), ...loaded],
      }));
      setSelectedIndexes((current) => ({
        ...current,
        [datasetId]: (current[datasetId] ?? []).length,
      }));
    } catch (uploadError) {
      setError(uploadError.message);
    }
  }

  function handleDatasetSelect(nextId) {
    setDatasetId(nextId);
    setError("");
  }

  function handleProfileChange(profileId) {
    setProfilesByDataset((current) => ({ ...current, [datasetId]: profileId }));
    setCompareProfileIds((current) => ({
      ...current,
      [datasetId]: current[datasetId] === profileId
        ? getAlternateProfile(dataset, profileId).id
        : current[datasetId],
    }));
  }

  function handleExportReport() {
    if (!metrics || !image) return;

    const report = {
      title: "BlueDepth image enhancement report",
      generatedAt: new Date().toISOString(),
      dataset: {
        id: dataset.id,
        name: dataset.name,
        fullName: dataset.fullName,
      },
      image: {
        fileName: image.name,
        source: image.source ?? "User upload",
        sourcePath: image.sourcePath ?? "",
      },
      profile: {
        id: profile.id,
        name: profile.name,
        description: profile.description,
        rationale: profile.reason,
        recordedObservation: image.profileId === profile.id ? image.observation : "",
      },
      measurements: {
        brightness: { unit: "mean luminance (0-1)", original: metrics.original.brightness, enhanced: metrics.enhanced.brightness },
        contrast: { unit: "luminance standard deviation (0-1)", original: metrics.original.contrast, enhanced: metrics.enhanced.contrast },
        colorSpread: { unit: "mean RGB range (0-1)", original: metrics.original.saturation, enhanced: metrics.enhanced.saturation },
        edgeSharpnessProxy: { unit: "Laplacian variance", original: metrics.original.sharpness, enhanced: metrics.enhanced.sharpness },
      },
      limitation: "Pixel statistics and edge activity are comparison aids, not perceptual-quality scores. Edge activity can rise with noise.",
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${image.name.replace(/\.[^.]+$/, "")}-blue-depth-report.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main className="app-shell">
      <a className="skip-link" href="#main-content">Skip to image workspace</a>
      <header className="topbar">
        <a aria-label="BlueDepth home" className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">◉</span>
          <span>BLUE<span>DEPTH</span></span>
        </a>
        <div className="topbar-note"><span className="status-dot" /> UNDERWATER IMAGE LAB</div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow hero-eyebrow">IMAGE ENHANCEMENT · VISUALIZATION</span>
          <h1>See beneath<br />the <em>surface.</em></h1>
          <p>Explore underwater image enhancement. Choose a dataset, compare techniques, and inspect what changes.</p>
        </div>
        <div aria-hidden="true" className="hero-orbit">
          <div className="orbit orbit-one"></div>
          <div className="orbit orbit-two"></div>
          <span className="orbit-core">◉</span>
          <span className="orbit-label">LIGHT<br />PENETRATION</span>
        </div>
      </section>

      <section className="dataset-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">01 / DATASET</span>
            <h2>Choose your dataset</h2>
          </div>
          <span className="section-aside">{datasets.length} underwater collections</span>
        </div>
        <DatasetSelector datasets={datasets} onSelect={handleDatasetSelect} selectedId={datasetId} />
      </section>

      <div className="workspace-grid" id="main-content" tabIndex="-1">
        <div className="visual-column">
          <ImageViewer
            dataset={dataset}
            images={images}
            isSampleLoading={isSampleLoading}
            onSelectImage={(index) => setSelectedIndexes((current) => ({ ...current, [datasetId]: index }))}
            onUpload={handleUpload}
            selectedIndex={selectedIndex}
          />
          {error && <div className="error-message" role="alert">{error}</div>}
          <ComparisonView
            alternateEnhanced={alternateResult?.src}
            alternateLabel={compareProfile.shortName}
            isAlternateLoading={isAlternateLoading}
            isProfileCompareEnabled={isProfileCompareEnabled}
            enhanced={result?.src}
            isLoading={isLoading}
            onEnableProfileCompare={() => setIsProfileCompareEnabled(true)}
            original={image?.src}
            primaryLabel={profile.shortName}
          />
        </div>
        <TechniqueInfo
          dataset={{ ...dataset, onProfileChange: handleProfileChange }}
          fileName={image?.name ?? "image"}
          compareProfile={compareProfile}
          isProfileCompareEnabled={isProfileCompareEnabled}
          metrics={metrics}
          onCompareProfileChange={(profileId) => setCompareProfileIds((current) => ({
            ...current,
            [datasetId]: profileId,
          }))}
          onExportReport={handleExportReport}
          recordedObservation={image?.profileId === profile.id ? image.observation : ""}
          onToggleProfileCompare={() => setIsProfileCompareEnabled((current) => !current)}
          outputSrc={result?.src}
          profile={profile}
        />
      </div>

      <footer className="footer">
        <span>BLUEDEPTH <i>·</i> UNDERWATER IMAGE ENHANCEMENT</span>
        <span>Images are processed locally in your browser.</span>
      </footer>
    </main>
  );
}
