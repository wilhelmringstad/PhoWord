import os
from huggingface_hub import snapshot_download

MODEL_NAME = "NbAiLab/nb-whisper-small"
WEIGHTS_FOLDER = os.path.join(os.path.dirname(__file__), "weights")

snapshot_download(
    repo_id=MODEL_NAME,
    local_dir=WEIGHTS_FOLDER,
    allow_patterns=["*.json", "*.txt", "model.safetensors"],
)

print("Model downloaded to", WEIGHTS_FOLDER)