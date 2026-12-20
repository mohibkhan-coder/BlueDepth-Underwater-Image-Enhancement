import { useState } from "react";

export default function ComparisonView({
  alternateEnhanced,
  alternateLabel,
  isAlternateLoading,
  isProfileCompareEnabled,
  enhanced,
  isLoading,
  onEnableProfileCompare,
  original,
  primaryLabel,
}) {
  const [viewMode, setViewMode] = useState("slider");
  const [split, setSplit] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [showEnhanced, setShowEnhanced] = useState(true);

  if (!original) {
    return (
      <section className="comparison panel empty-comparison">
        <div className="empty-art" aria-hidden="true">
          <span>◉</span><i></i><b></b>
        </div>
        <h2>Image preview</h2>
        <p>Select a sample image or add an image to compare the original with its enhanced result.</p>
      </section>
    );
  }

  if (isLoading || !enhanced) {
    return (
      <section className="comparison panel">
        <div className="processing-state" aria-live="polite">
          {isLoading ? (
            <>
              <span className="spinner" />
              <span>Enhancing image in your browser…</span>
            </>
          ) : (
            <span>The enhanced preview is unavailable. Check the error message above.</span>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="comparison panel">
      <div className="comparison-heading">
        <div>
          <span className="eyebrow">VISUAL COMPARISON</span>
          <h2>Before <span className="muted">/</span> after</h2>
        </div>
        <div className="comparison-tools">
          <div aria-label="Comparison layout" className="segmented-control" role="group">
            <button
              aria-pressed={viewMode === "slider"}
              onClick={() => setViewMode("slider")}
              type="button"
            >
              Slider
            </button>
            <button
              aria-pressed={viewMode === "side"}
              onClick={() => setViewMode("side")}
              type="button"
            >
              Side by side
            </button>
            <button
              aria-pressed={viewMode === "profiles"}
              onClick={() => {
                setViewMode("profiles");
                onEnableProfileCompare();
              }}
              type="button"
            >
              Profile A/B
            </button>
          </div>
          <div aria-label="Image zoom" className="zoom-control" role="group">
            <button
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => setZoom((current) => Math.max(1, current - 0.25))}
              type="button"
            >
              −
            </button>
            <span>{Math.round(zoom * 100)}%</span>
            <button
              aria-label="Zoom in"
              disabled={zoom >= 2.5}
              onClick={() => setZoom((current) => Math.min(2.5, current + 0.25))}
              type="button"
            >
              +
            </button>
          </div>
          <button
            aria-pressed={showEnhanced}
            className="enhancement-toggle"
            disabled={viewMode === "profiles"}
            onClick={() => setShowEnhanced((current) => !current)}
            type="button"
            title={viewMode === "profiles" ? "The profile comparison already shows enhanced outputs" : undefined}
          >
            {showEnhanced ? "Hide enhanced" : "Show enhanced"}
          </button>
        </div>
      </div>

      {viewMode === "side" ? (
        <div className={`side-by-side ${showEnhanced ? "" : "original-only"}`}>
          <figure>
            <img alt="Original underwater image" src={original} style={{ transform: `scale(${zoom})` }} />
            <figcaption>ORIGINAL</figcaption>
          </figure>
          {showEnhanced && (
            <figure>
              <img alt="Enhanced underwater image" src={enhanced} style={{ transform: `scale(${zoom})` }} />
              <figcaption>ENHANCED</figcaption>
            </figure>
          )}
        </div>
      ) : viewMode === "profiles" ? (
        isAlternateLoading ? (
          <div className="processing-state" aria-live="polite">
            <span className="spinner" />
            <span>Processing profile B…</span>
          </div>
        ) : isProfileCompareEnabled && alternateEnhanced ? (
          <div className="profile-comparison">
            <figure>
              <img alt={`Enhanced with ${primaryLabel}`} src={enhanced} style={{ transform: `scale(${zoom})` }} />
              <figcaption><span>PROFILE A</span>{primaryLabel}</figcaption>
            </figure>
            <figure>
              <img alt={`Enhanced with ${alternateLabel}`} src={alternateEnhanced} style={{ transform: `scale(${zoom})` }} />
              <figcaption><span>PROFILE B</span>{alternateLabel}</figcaption>
            </figure>
          </div>
        ) : (
          <div className="processing-state">
            Select “Compare profiles” in Technique notes to start an A/B test.
          </div>
        )
      ) : (
        <>
          <div className="slider-stage">
            <img
              alt="Original underwater image"
              className="stage-base"
              src={original}
              style={{ transform: `scale(${zoom})` }}
            />
            {showEnhanced && (
              <div className="stage-enhanced" style={{ clipPath: `inset(0 0 0 ${100 - split}%)` }}>
                <img alt="Enhanced underwater image" src={enhanced} style={{ transform: `scale(${zoom})` }} />
              </div>
            )}
            <span className="image-tag tag-original">ORIGINAL</span>
            {showEnhanced && (
              <>
                <span className="image-tag tag-enhanced">ENHANCED</span>
                <div aria-hidden="true" className="split-line" style={{ left: `${split}%` }}>
                  <span>↔</span>
                </div>
              </>
            )}
          </div>
          {showEnhanced && (
            <label className="slider-control">
              <span>Original</span>
              <input
                aria-label="Reveal more of the enhanced image"
                max="100"
                min="0"
                onChange={(event) => setSplit(Number(event.target.value))}
                type="range"
                value={split}
              />
              <span>Enhanced</span>
            </label>
          )}
        </>
      )}
      <p className="comparison-hint">
        {showEnhanced
          ? "Compare the original and enhanced image. Processing runs locally in this browser."
          : "Showing the original image only."}
      </p>
    </section>
  );
}
