export function SpeechResult({ url }: { url: string }) {
  return (
    <div className="space-y-3">
      <audio
        controls
        preload="metadata"
        aria-label="Saved speech playback"
        className="w-full max-w-md"
        src={url}
      >
        Your browser does not support audio playback. Download the saved audio below.
      </audio>
      <a
        href={url}
        download
        className="text-sm font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
      >
        Download saved audio
      </a>
    </div>
  );
}
