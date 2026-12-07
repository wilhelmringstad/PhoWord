CLASSES = [
    "banana",
    "apple",
    "energy_drink",
    "chewing_gum",
    "health_supplement",
    "canned_corn",
    "pasta",
    "toothpaste",
    "yoghurt_drink",
    "shower_gel",
]

VIDEO_FOLDER = "data/videos"
RAW_DATA_FOLDER = "data/raw"
PROCESSED_DATA_FOLDER = "data/processed"
CHECKPOINT_FOLDER = "checkpoints"
RESULTS_FOLDER = "results"

IMAGE_SIZE = 128
BATCH_SIZE = 16
LEARNING_RATE = 0.001
EPOCHS = 10

#trains every version 5 times so we can do t-test
SEEDS = [1, 2, 3, 4, 5]