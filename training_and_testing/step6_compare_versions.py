import os
import pandas as pd
import matplotlib.pyplot as plt
from scipy.stats import ttest_ind, shapiro, levene
from config import RESULTS_FOLDER

results = pd.read_csv(os.path.join(RESULTS_FOLDER, "test_results.csv"))
accuracy_a = results[results["version"] == "A"]["test_accuracy"]
accuracy_b = results[results["version"] == "B"]["test_accuracy"]

print("Version A mean:", round(accuracy_a.mean(), 3), "std:", round(accuracy_a.std(), 3))
print("Version B mean:", round(accuracy_b.mean(), 3), "std:", round(accuracy_b.std(), 3))

#checks the rules for t-test first
print("Normal distribution A (Shapiro) p =", round(shapiro(accuracy_a).pvalue, 3))
print("Normal distribution B (Shapiro) p =", round(shapiro(accuracy_b).pvalue, 3))
print("Equal variance (Levene) p =", round(levene(accuracy_a, accuracy_b).pvalue, 3))

test = ttest_ind(accuracy_a, accuracy_b)
print("t-test: t =", round(test.statistic, 3), "p =", test.pvalue)

if test.pvalue < 0.05:
    print("The difference is statistically significant (p < 0.05)")
else:
    print("No statistically significant difference (p >= 0.05)")

plt.figure(figsize=(12, 5))
for i, version in enumerate(["A", "B"]):
    history = pd.read_csv(os.path.join(RESULTS_FOLDER, "version_" + version + "_seed_1_history.csv"))
    plt.subplot(1, 2, i + 1)
    plt.plot(history["epoch"], history["train_loss"], label="training")
    plt.plot(history["epoch"], history["val_loss"], label="validation")
    plt.title("Version " + version)
    plt.xlabel("Epoch")
    plt.ylabel("Loss")
    plt.legend()
plt.tight_layout()
plt.savefig(os.path.join(RESULTS_FOLDER, "training_curves.png"))
plt.close()

plt.figure(figsize=(6, 5))
plt.boxplot([accuracy_a, accuracy_b], tick_labels=["Version A", "Version B"])
plt.ylabel("Test accuracy")
plt.title("Test accuracy over 5 training runs")
plt.savefig(os.path.join(RESULTS_FOLDER, "accuracy_comparison.png"))
plt.close()