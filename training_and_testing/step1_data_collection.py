import os
import cv2
from config import CLASSES, VIDEO_FOLDER, RAW_DATA_FOLDER

#takes every 10th frame, the ones between are almost the same
FRAME_STEP = 10

for class_name in CLASSES:
    video_folder = os.path.join(VIDEO_FOLDER, class_name)
    image_folder = os.path.join(RAW_DATA_FOLDER, class_name)
    os.makedirs(video_folder, exist_ok=True)
    os.makedirs(image_folder, exist_ok=True)

    for video_name in os.listdir(video_folder):
        if video_name.startswith("."):
            continue

        video_path = os.path.join(video_folder, video_name)
        video = cv2.VideoCapture(video_path)
        frame_number = 0
        saved = 0

        while True:
            success, frame = video.read()
            if not success:
                break

            if frame_number % FRAME_STEP == 0:
                image_name = video_name.split(".")[0] + "_" + str(frame_number) + ".jpg"
                cv2.imwrite(os.path.join(image_folder, image_name), frame)
                saved += 1

            frame_number += 1

        video.release()
        print(class_name, video_name, saved, "images")