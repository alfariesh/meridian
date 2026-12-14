import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** The code people scan to send a signal, with the address spelled out for those who type. */
export function JoinCard({ code }: { code: string }) {
  const url = `${window.location.origin}/r/${code}/join`;
  const path = `/r/${code}/join`;
  const display = `${window.location.host}${path}`;
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(url, {
      type: "svg",
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#0a0d14", light: "#0000" },
    })
      .then((markup) => {
        if (!cancelled) setSvg(markup);
      })
      .catch(() => {
        if (!cancelled) setSvg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <aside className="room-join panel" aria-label="Join this room">
      <div
        className="qr"
        role="img"
        aria-label={`QR code that opens ${display}`}
        // The markup comes from the QR library, generated from our own URL.
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <div className="join-text">
        <p className="eyebrow">Send a signal</p>
        <p className="join-how">Scan with your phone, or open</p>
        <a className="join-url" href={url} target="_blank" rel="noreferrer">
          <span>{window.location.host}</span>
          <span>{path}</span>
        </a>
        <p className="join-code-big num" aria-label={`Room code ${code.split("").join(" ")}`}>
          {code}
        </p>
      </div>
    </aside>
  );
}
