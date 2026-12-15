"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** A scannable QR code for a ticket code, drawn in the browser. */
export function TicketQr({ code, size = 120 }: { code: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: size * 2, color: { dark: "#2B1810", light: "#FFFFFF" } }).then(setSrc, () => setSrc(null));
  }, [code, size]);
  return src ? (
    // A generated data URL, so the image optimizer doesn't apply.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={`QR code for ticket ${code}`} width={size} height={size} className="rounded-lg bg-white" />
  ) : (
    <span className="block rounded-lg bg-ivory-200" style={{ width: size, height: size }} aria-hidden="true" />
  );
}
