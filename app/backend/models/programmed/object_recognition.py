import io
import os
import sys
import torch
import torch.nn as nn
from PIL import Image
from torchvision import models, transforms

WEIGHTS_FILE = os.path.join(os.path.dirname(__file__), "weights", "object_model.pt")
#has to be in alphabetic order like the folders in training
CLASS_NAMES = [
    "apple",
    "banana",
    "canned_corn",
    "chewing_gum",
    "energy_drink",
    "health_supplement",
    "pasta",
    "shower_gel",
    "toothpaste",
    "yoghurt_drink",
]
IMAGE_SIZE = 128

model = models.resnet18(weights=None)
model.fc = nn.Linear(model.fc.in_features, len(CLASS_NAMES))
model.load_state_dict(torch.load(WEIGHTS_FILE, map_location="cpu"))
model.eval()

transform = transforms.Compose([
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


def crop_to_square(image):
    width, height = image.size
    side = min(width, height)
    left = (width - side) // 2
    top = (height - side) // 2
    return image.crop((left, top, left + side, top + side))


def get_confidence(result):
    return result["confidence"]


def recognize(image_bytes):
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    #same crop as in step 2
    image = crop_to_square(image)
    tensor = transform(image).unsqueeze(0)

    with torch.no_grad():
        outputs = model(tensor)
        probabilities = torch.softmax(outputs, dim=1)[0]

    results = []
    for i in range(len(CLASS_NAMES)):
        results.append({"object": CLASS_NAMES[i], "confidence": probabilities[i].item()})
    results.sort(key=get_confidence, reverse=True)
    return results


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as file:
        print(recognize(file.read()))