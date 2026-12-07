import os
import torch
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.metrics import confusion_matrix, ConfusionMatrixDisplay
from config import CHECKPOINT_FOLDER, RESULTS_FOLDER, SEEDS
from dataset import get_loader
from step3_model_architecture import build_model

if torch.backends.mps.is_available():
    device = "mps"
else:
    device = "cpu"

test_loader = get_loader("test", train=False)
class_names = test_loader.dataset.classes
results = []


def show_example(position, index, labels, predictions):
    image_path = test_loader.dataset.samples[index][0]
    guess = class_names[predictions[index]]
    answer = class_names[labels[index]]
    if guess == answer:
        color = "green"
    else:
        color = "red"
    plt.subplot(2, 5, position)
    plt.imshow(plt.imread(image_path))
    plt.title("guess: " + guess + "\ntrue: " + answer, color=color)
    plt.axis("off")


for version in ["A", "B"]:
    best_accuracy = -1
    best_labels = []
    best_predictions = []

    for seed in SEEDS:
        name = "version_" + version + "_seed_" + str(seed)
        model = build_model(version)
        model.load_state_dict(torch.load(os.path.join(CHECKPOINT_FOLDER, name + ".pt"), map_location=device))
        model = model.to(device)
        model.eval()

        all_labels = []
        all_predictions = []
        with torch.no_grad():
            for images, labels in test_loader:
                outputs = model(images.to(device))
                predictions = outputs.argmax(dim=1).cpu()
                all_labels += labels.tolist()
                all_predictions += predictions.tolist()

        correct = 0
        for i in range(len(all_labels)):
            if all_labels[i] == all_predictions[i]:
                correct += 1
        accuracy = correct / len(all_labels)

        results.append({"version": version, "seed": seed, "test_accuracy": accuracy})
        print(name, "test accuracy", round(accuracy, 3))

        #best run is used for the pictures
        if accuracy > best_accuracy:
            best_accuracy = accuracy
            best_labels = all_labels
            best_predictions = all_predictions

    matrix = confusion_matrix(best_labels, best_predictions)
    display = ConfusionMatrixDisplay(matrix, display_labels=class_names)
    figure, axis = plt.subplots(figsize=(10, 9))
    display.plot(ax=axis, xticks_rotation=45)
    plt.title("Version " + version)
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_FOLDER, "confusion_matrix_" + version + ".png"))
    plt.close()

    plt.figure(figsize=(16, 7))
    for class_index in range(len(class_names)):
        positions = []
        for i in range(len(best_labels)):
            if best_labels[i] == class_index:
                positions.append(i)
        show_example(class_index + 1, positions[len(positions) // 2], best_labels, best_predictions)
    plt.tight_layout()
    plt.savefig(os.path.join(RESULTS_FOLDER, "examples_" + version + ".png"))
    plt.close()

    #max 10 wrong guesses, spread over the test set
    mistakes = []
    for i in range(len(best_labels)):
        if best_labels[i] != best_predictions[i]:
            mistakes.append(i)

    if len(mistakes) > 0:
        count = min(10, len(mistakes))
        plt.figure(figsize=(16, 7))
        for number in range(count):
            show_example(number + 1, mistakes[number * len(mistakes) // count], best_labels, best_predictions)
        plt.tight_layout()
        plt.savefig(os.path.join(RESULTS_FOLDER, "mistakes_" + version + ".png"))
        plt.close()

pd.DataFrame(results).to_csv(os.path.join(RESULTS_FOLDER, "test_results.csv"), index=False)