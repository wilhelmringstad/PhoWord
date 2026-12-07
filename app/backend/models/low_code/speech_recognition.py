import io
import os
import sys
import wave
import numpy as np
from transformers import pipeline

WEIGHTS_FOLDER = os.path.join(os.path.dirname(__file__), "weights")
SAMPLE_RATE = 16000

recognizer = pipeline("automatic-speech-recognition", model=WEIGHTS_FOLDER)


def transcribe(wav_bytes):
    with wave.open(io.BytesIO(wav_bytes), "rb") as wav_file:
        frames = wav_file.readframes(wav_file.getnframes())

    #makes the sound to numbers between -1 and 1
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768

    result = recognizer(
        {"raw": audio, "sampling_rate": SAMPLE_RATE},
        generate_kwargs={"task": "transcribe", "language": "no"},
    )
    return result["text"].strip()


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as file:
        print(transcribe(file.read()))