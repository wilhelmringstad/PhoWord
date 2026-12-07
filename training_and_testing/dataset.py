import os
from torchvision import datasets, transforms
from torch.utils.data import DataLoader
from config import PROCESSED_DATA_FOLDER, IMAGE_SIZE, BATCH_SIZE

MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]

#only the training pictures get flipped, rotated and different light
train_transform = transforms.Compose([
    transforms.RandomHorizontalFlip(),
    transforms.RandomRotation(15),
    transforms.ColorJitter(brightness=0.3, contrast=0.3),
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(MEAN, STD),
])

test_transform = transforms.Compose([
    transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(MEAN, STD),
])


def get_loader(split, train):
    folder = os.path.join(PROCESSED_DATA_FOLDER, split)

    if train:
        dataset = datasets.ImageFolder(folder, transform=train_transform)
        loader = DataLoader(dataset, batch_size=BATCH_SIZE, shuffle=True)
    else:
        dataset = datasets.ImageFolder(folder, transform=test_transform)
        loader = DataLoader(dataset, batch_size=BATCH_SIZE, shuffle=False)

    return loader