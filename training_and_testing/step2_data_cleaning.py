import os
import hashlib
import cv2
import pandas as pd
from config import CLASSES, RAW_DATA_FOLDER, PROCESSED_DATA_FOLDER, RESULTS_FOLDER, IMAGE_SIZE

#50 on the big pictures removed most of the bananas and apples, 300 on 128x128 works fine
BLUR_LIMIT = 300

summary = []

for class_name in CLASSES:
    class_folder = os.path.join(RAW_DATA_FOLDER, class_name)
    images = {}
    seen_hashes = []
    raw_images = 0
    unreadable = 0
    duplicates = 0
    blurry = 0

    for image_name in os.listdir(class_folder):
        if image_name.startswith("."):
            continue
        raw_images += 1

        image_path = os.path.join(class_folder, image_name)
        image = cv2.imread(image_path)
        if image is None:
            unreadable += 1
            continue

        with open(image_path, "rb") as file:
            image_hash = hashlib.md5(file.read()).hexdigest()
        if image_hash in seen_hashes:
            duplicates += 1
            continue
        seen_hashes.append(image_hash)

        #cuts out a square in the middle and makes it smaller
        height, width = image.shape[:2]
        side = min(height, width)
        top = (height - side) // 2
        left = (width - side) // 2
        image = image[top:top + side, left:left + side]
        image = cv2.resize(image, (IMAGE_SIZE, IMAGE_SIZE))

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        if cv2.Laplacian(gray, cv2.CV_64F).var() < BLUR_LIMIT:
            blurry += 1
            continue

        video_name, frame_number = image_name.rsplit(".", 1)[0].rsplit("_", 1)
        if video_name not in images:
            images[video_name] = {}
        images[video_name][int(frame_number)] = image

    #last video is not used in training, first half is val and second half is test
    video_names = sorted(images)
    held_out_video = video_names[-1]
    counts = {"train": 0, "val": 0, "test": 0}

    for video_name in video_names:
        frame_numbers = sorted(images[video_name])
        middle = len(frame_numbers) // 2

        for index, frame_number in enumerate(frame_numbers):
            if video_name != held_out_video:
                split = "train"
            elif index < middle:
                split = "val"
            else:
                split = "test"

            split_folder = os.path.join(PROCESSED_DATA_FOLDER, split, class_name)
            os.makedirs(split_folder, exist_ok=True)
            file_name = video_name + "_" + str(frame_number) + ".jpg"
            cv2.imwrite(os.path.join(split_folder, file_name), images[video_name][frame_number])
            counts[split] += 1

    summary.append({
        "class": class_name,
        "raw_images": raw_images,
        "unreadable": unreadable,
        "duplicates": duplicates,
        "blurry": blurry,
        "held_out_video": held_out_video,
        "train": counts["train"],
        "val": counts["val"],
        "test": counts["test"],
    })

table = pd.DataFrame(summary)
print(table.to_string())

os.makedirs(RESULTS_FOLDER, exist_ok=True)
table.to_csv(os.path.join(RESULTS_FOLDER, "data_cleaning_summary.csv"), index=False)