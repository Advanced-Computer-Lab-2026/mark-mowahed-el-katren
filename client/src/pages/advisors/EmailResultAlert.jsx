import { ExternalLink } from "lucide-react";
import { Alert } from "../../components/ui";
import "./Advisors.css";

// In development, email goes to a test inbox, so its preview links are shown with the result.
export default function EmailResultAlert({ result, onDismiss }) {
    return (
        <Alert tone={result.tone} onDismiss={onDismiss}>
            {result.text}
            {result.previews?.length > 0 && (
                <span className="advisor-email-links">
                    {result.previews.map(({ label, url }) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                            {label} <ExternalLink size={13} aria-hidden="true" />
                        </a>
                    ))}
                    <span className="muted">Test inbox</span>
                </span>
            )}
        </Alert>
    );
}
