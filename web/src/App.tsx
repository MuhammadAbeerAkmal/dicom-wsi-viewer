import { useEffect, useState } from "react";
import { getSlide, listSlides, type Slide } from "./api";

// The whole viewer page: a slide menu on the left, the chosen slide on the right
export default function App() {
  const [slideIds, setSlideIds] = useState<string[]>([]);
  const [slide, setSlide] = useState<Slide | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Once, when the page opens: ask the api which slides exist
  useEffect(() => {
    listSlides()
      .then(setSlideIds)
      .catch((reason) => setError(String(reason)));
  }, []);

  // When a slide is clicked: ask the api for its zoom levels
  async function openSlide(id: string) {
    setLoadingId(id);
    setError(null);
    try {
      setSlide(await getSlide(id));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="layout">
      <nav className="sidebar">
        <h1>DICOM WSI Viewer</h1>
        <ul>
          {slideIds.map((id) => (
            <li key={id}>
              <button
                type="button"
                aria-pressed={slide?.id === id}
                onClick={() => openSlide(id)}
              >
                {id}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main className="main">
        {error && <p className="error">{error}</p>}
        {loadingId && <p>Opening {loadingId}…</p>}
        {!loadingId && slide && (
          <p>
            {slide.id}: {slide.levels.length} zoom levels, the most detailed is{" "}
            {slide.levels[0].width} × {slide.levels[0].height} pixels
          </p>
        )}
        {!loadingId && !slide && !error && <p>Choose a slide on the left.</p>}
      </main>
    </div>
  );
}
