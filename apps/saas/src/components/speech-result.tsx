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
      <a href={url} download className="text-sm text-accent-700 underline">
        Download saved audio
      </a>
    </div>
  );
}
