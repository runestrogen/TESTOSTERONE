
import { useId, useState } from "react";
import { glossary, type CryptoTermKey } from "../data/glossary";

type CryptoTermProps = {
    term: CryptoTermKey;
};

export default function CryptoTerm({ term }: CryptoTermProps) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const definition = glossary[term];

    return (
        <span className="crypto-term">
        <button
        type="button"
        className="crypto-term__trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        >
        {definition.title}
        </button>

        {open && (
            <span
            className="crypto-term__popover"
            id={panelId}
            role="note"
            >
            <span className="crypto-term__title">
            {definition.title}
            </span>

            <span className="crypto-term__short">
            {definition.short}
            </span>

            <span className="crypto-term__detail">
            {definition.detail}
            </span>

            <span className="crypto-term__example">
            <strong>Example:</strong> {definition.example}
            </span>

            <button
            type="button"
            className="crypto-term__close"
            onClick={() => setOpen(false)}
            aria-label={`Close ${definition.title} explanation`}
            >
            Close
            </button>
            </span>
        )}
        </span>
    );
}
