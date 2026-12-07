import os
import torch
import torch.nn as nn
import pandas as pd
from config import CHECKPOINT_FOLDER, RESULTS_FOLDER, LEARNING_RATE, EPOCHS, SEEDS
from dataset import get_loader
from step3_model_architecture import build_model

if torch.backends.mps.is_available():
    device = "mps"
else:
    device = "cpu"

os.makedirs(CHECKPOINT_FOLDER, exist_ok=True)
os.makedirs(RESULTS_FOLDER, exist_ok=True)

train_loader = get_loader("train", train=True)
val_loader = get_loader("val", train=False)
loss_function = nn.CrossEntropyLoss()


def run_epoch(model, loader, optimizer=None):
    total_loss = 0
    correct = 0
    total = 0

    for images, labels in loader:
        images = images.to(device)
        labels = labels.to(device)

        outputs = model(images)
        loss = loss_function(outputs, labels)

        #only learns on training, not on validation
        if optimizer is not None:
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()

        total_loss += loss.item() * len(labels)
        predictions = outputs.argmax(dim=1)
        correct += (predictions == labels).sum().item()
        total += len(labels)

    return total_loss / total, correct / total


for version in ["A", "B"]:
    for seed in SEEDS:
        torch.manual_seed(seed)
        model = build_model(version).to(device)
        optimizer = torch.optim.Adam(model.parameters(), lr=LEARNING_RATE)
        name = "version_" + version + "_seed_" + str(seed)
        history = []
        best_val_accuracy = -1

        for epoch in range(1, EPOCHS + 1):
            model.train()
            train_loss, train_accuracy = run_epoch(model, train_loader, optimizer)

            model.eval()
            with torch.no_grad():
                val_loss, val_accuracy = run_epoch(model, val_loader)

            history.append({
                "epoch": epoch,
                "train_loss": train_loss,
                "train_accuracy": train_accuracy,
                "val_loss": val_loss,
                "val_accuracy": val_accuracy,
            })
            print(name, "epoch", epoch, "train acc", round(train_accuracy, 3), "val acc", round(val_accuracy, 3))

            #saves the epoch with best val accuracy
            if val_accuracy > best_val_accuracy:
                best_val_accuracy = val_accuracy
                torch.save(model.state_dict(), os.path.join(CHECKPOINT_FOLDER, name + ".pt"))

        pd.DataFrame(history).to_csv(os.path.join(RESULTS_FOLDER, name + "_history.csv"), index=False)