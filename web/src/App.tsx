import { useEffect, useRef, useState } from "react";
import { getSlide, listSlides, type Slide } from "./api/slides";
import SlideViewer from "./viewer/SlideViewer";

// The whole viewer page: a slide menu on the left, the chosen slide on the right
export default function App() {
  const [slideIds, setSlideIds] = useState<string[]>([]);
  const [slide, setSlide] = useState<Slide | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latestId = useRef<string | null>(null);

  // Once, when the page opens: ask the api which slides exist
  useEffect(() => {
    listSlides()
      .then(setSlideIds)
      .catch((reason) => setError(String(reason)));
  }, []);

  // When a slide is clicked: ask the api for its zoom levels
  async function openSlide(id: string) {
    latestId.current = id;
    setLoadingId(id);
    setError(null);
    try {
      const result = await getSlide(id);
      if (latestId.current === id) setSlide(result);
    } catch (reason) {
      if (latestId.current === id) setError(String(reason));
    } finally {
      if (latestId.current === id) setLoadingId(null);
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
        {!loadingId && !error && slide && slide.levels.length === 0 && (
          <p>{slide.id} has no zoom levels that can be shown.</p>
        )}
        {!loadingId && !error && slide && slide.levels.length > 0 && (
          <SlideViewer slide={slide} />
        )}
        {!loadingId && !slide && !error && <p>Choose a slide on the left.</p>}
      </main>
    </div>
  );
}
