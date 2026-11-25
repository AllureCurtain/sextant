# Test media

`speech.mp3` is an original 250 ms silent mono MP3 generated locally with FFmpeg
(`anullsrc`, 24 kHz, 48 kbit/s). It contains no recorded voice or third-party media.
Tests read this checked-in fixture; they do not require FFmpeg or an external
speech provider. Browser metadata/playback checks use the actual audio bytes.
