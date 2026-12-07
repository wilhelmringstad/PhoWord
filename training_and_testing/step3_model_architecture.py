import torch.nn as nn
from torchvision import models
from config import CLASSES, IMAGE_SIZE


#version A, our own small cnn from scratch
class SimpleCNN(nn.Module):
    def __init__(self, number_of_classes):
        super().__init__()
        self.conv1 = nn.Conv2d(3, 16, kernel_size=3, padding=1)
        self.conv2 = nn.Conv2d(16, 32, kernel_size=3, padding=1)
        self.conv3 = nn.Conv2d(32, 64, kernel_size=3, padding=1)
        self.pool = nn.MaxPool2d(2)
        self.relu = nn.ReLU()
        self.flatten = nn.Flatten()
        self.dropout = nn.Dropout(0.5)
        self.fc1 = nn.Linear(64 * (IMAGE_SIZE // 8) * (IMAGE_SIZE // 8), 128)
        self.fc2 = nn.Linear(128, number_of_classes)

    def forward(self, x):
        x = self.pool(self.relu(self.conv1(x)))
        x = self.pool(self.relu(self.conv2(x)))
        x = self.pool(self.relu(self.conv3(x)))
        x = self.flatten(x)
        x = self.dropout(self.relu(self.fc1(x)))
        x = self.fc2(x)
        return x


def build_model(version):
    if version == "A":
        model = SimpleCNN(len(CLASSES))
    else:
        #version B, resnet18 from imagenet, we only train last layer
        model = models.resnet18(weights=models.ResNet18_Weights.DEFAULT)
        for parameter in model.parameters():
            parameter.requires_grad = False
        model.fc = nn.Linear(model.fc.in_features, len(CLASSES))
    return model


if __name__ == "__main__":
    for version in ["A", "B"]:
        model = build_model(version)
        total = 0
        trainable = 0
        for parameter in model.parameters():
            total += parameter.numel()
            if parameter.requires_grad:
                trainable += parameter.numel()
        print("Version", version, "parameters:", total, "trainable:", trainable)