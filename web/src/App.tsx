import { useEffect, useRef, useState } from "react";
import { getSlide, listSlides, type Slide } from "./api/slides";
import AnnotationList, { type SlideShapes } from "./annotations/AnnotationList";
import SlideViewer from "./viewer/SlideViewer";

// How often to ask for the list of slides again, in milliseconds.
// New slides then show up while they are still being downloaded
const LIST_REFRESH = 10_000;

// The whole viewer page: a slide menu on the left, the chosen slide on the right
export default function App() {
  const [slideIds, setSlideIds] = useState<string[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [slide, setSlide] = useState<Slide | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shapes, setShapes] = useState<SlideShapes | null>(null);
  const latestId = useRef<string | null>(null);

  // Ask the api which slides exist: when the page opens, then every 10 seconds
  useEffect(() => {
    const refresh = () =>
      listSlides().then(
        (ids) => {
          setSlideIds(ids);
          setListFailed(false);
        },
        () => setListFailed(true),
      );
    refresh();
    const timer = window.setInterval(refresh, LIST_REFRESH);
    return () => window.clearInterval(timer);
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
        {listFailed && (
          <p className="hint">Can't reach the api. Trying again…</p>
        )}
        {!listFailed && slideIds.length === 0 && (
          <p className="hint">
            No slides yet. They appear here as soon as they are downloaded.
          </p>
        )}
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
        {shapes && <AnnotationList {...shapes} />}
      </nav>
      <main className="main">
        {error && <p className="error">{error}</p>}
        {loadingId && <p>Opening {loadingId}…</p>}
        {!loadingId && !error && slide && slide.levels.length === 0 && (
          <p>{slide.id} has no zoom levels that can be shown.</p>
        )}
        {!loadingId && !error && slide && slide.levels.length > 0 && (
          <SlideViewer slide={slide} onShapesChange={setShapes} />
        )}
        {!loadingId && !slide && !error && <p>Choose a slide on the left.</p>}
      </main>
    </div>
  );
}
