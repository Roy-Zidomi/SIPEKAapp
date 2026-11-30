"use client";

import { Minus, Plus } from "@phosphor-icons/react";

import { useTheme } from "@/components/theme/theme-provider";
import { stepTextSize, textSizePercent, textSizes } from "@/lib/text-size";

/** Smaller or larger text for the whole app, remembered on this device. */
export function TextSizeControl() {
  const { textSize, setTextSize } = useTheme();
  const atMin = textSize === textSizes[0];
  const atMax = textSize === textSizes[textSizes.length - 1];
  return <div aria-label="Ukuran teks" className="text-size-control" role="group">
    <span className="text-size-label">Ukuran teks</span>
    <div className="text-size-buttons">
      <button aria-label="Perkecil teks" className="text-size-button" disabled={atMin} onClick={() => setTextSize(stepTextSize(textSize, -1))} title="Perkecil teks" type="button">
        <Minus aria-hidden="true" size={16} />
      </button>
      {/* A live span rather than <output>, whose implicit status role would clash with page status messages. */}
      <span aria-live="polite" className="text-size-value">{textSizePercent[textSize]}%</span>
      <button aria-label="Perbesar teks" className="text-size-button" disabled={atMax} onClick={() => setTextSize(stepTextSize(textSize, 1))} title="Perbesar teks" type="button">
        <Plus aria-hidden="true" size={16} />
      </button>
    </div>
  </div>;
}
