import { Mark } from "../components/Icons.tsx";
import { Link } from "../lib/router.tsx";

export function NotFound({ reason }: { reason: "room" | "page" }) {
  return (
    <main className="notfound">
      <Link href="/" className="wordmark" aria-label="Meridian home">
        <Mark /> Meridian
      </Link>
      <p className="eyebrow">Off the map</p>
      <h1 className="display">
        {reason === "room" ? (
          <>
            That room code <em>does not exist.</em>
          </>
        ) : (
          <>
            There is nothing <em>at this address.</em>
          </>
        )}
      </h1>
      <p className="notfound-text">
        {reason === "room"
          ? "Room codes have five characters, like K7M2Q. Check the code on the shared screen and try again."
          : "The page may have moved, or the link may be incomplete."}
      </p>
      <Link href="/" className="btn btn-primary">
        Back to Meridian
      </Link>
    </main>
  );
}
