# PhoWord

**Learn Norwegian from the things around you.**

PhoWord is a web app for international students who just moved to Norway. You hold an everyday item up to the laptop camera, and the app tells you what it's called in Norwegian. Then you practise saying it in a short scene at the till in a shop. Everything runs locally on a normal laptop, so your photos and voice recordings never leave your machine.

This was our final project in Machine Learning (KIUA2000) at Inland Norway University (INN), autumn 2026.

▶ **[Watch the demo video](https://www.youtube.com/watch?v=3SO8THQNHaY)**

![The Collect screen: a can of corn held up to the camera, recognised as "en boks mais" with 99% confidence](docs/collect-screen.jpg)

## How it works

PhoWord is built around three short steps, about five minutes a day:

1. **Collect.** Take a photo of a product. An image model recognises it and shows you the Norwegian word and a sentence to use at the till. If the model is less than 60% sure, you pick the right word yourself.
2. **Practise.** Say the sentence out loud in a short shop scene. A Norwegian speech model writes down what you said, and the app checks it word by word and tells you exactly which word to fix (for example *en* vs. *et*).
3. **Talk.** Use the word in a real conversation with a Norwegian student. We left AI out of this step on purpose.

A streak counter keeps track of how many days in a row you've practised.

We picked the shop because that's where most new students first have to speak Norwegian. Lectures are in English, but at Rema or Kiwi the cashier usually starts in Norwegian.

## The models

**Image recognition (trained by us).** We compared two CNNs on the same data:

- **Version A:** a small CNN we built and trained from scratch
- **Version B:** ResNet18 pre-trained on ImageNet, where we only trained a new last layer (transfer learning)

We trained each version five times with different seeds. On videos the models had never seen, version A got 90.9% mean test accuracy and version B got 95.1%. A t-test gave p = 0.000013, and even the worst ResNet18 run beat the best from-scratch run. The app uses ResNet18.

<img src="training_and_testing/results/accuracy_comparison.png" alt="Box plot of test accuracy over 5 runs: version A around 0.90–0.92, version B around 0.94–0.96" width="450">

**Speech recognition (pre-trained).** [NB-Whisper Small](https://huggingface.co/NbAiLab/nb-whisper-small) from the National Library of Norway, about 244M parameters. It's Whisper trained further on around 66,000 hours of Norwegian speech. We picked Small because Medium and Large were too slow to answer while you're standing at the till.

## The dataset

We couldn't find a dataset of Norwegian grocery products, so we made our own. We filmed 60 short videos of 10 products (banana, apple, energy drink, chewing gum, cod liver oil, canned corn, pasta, toothpaste, a yoghurt drink and shower gel) in different rooms and lighting, and saved every 10th frame. That gave about 12,000 images.

The cleaning step removes broken files and duplicates (using MD5 hashes), crops each image to a 128×128 square and removes blurry images using the variance of the Laplacian. The last video of every product is kept completely out of training and used only for validation and testing, so the model is always tested on footage it hasn't seen before.

The videos aren't in the repo because they're too big, but all results, plots and confusion matrices are in [`training_and_testing/results`](training_and_testing/results).

## What we learned

- **A good test matters as much as a good model.** In our first round we split each video by time, so test images were only seconds away from training images. Both models looked almost perfect. Only when we tested on completely unseen videos could we see that the pre-trained model is actually much better.
- **Check the data cleaning too.** Our first blur threshold removed almost all the fruit images, because smooth things like a banana peel don't have many sharp edges. We had to look at our own data and adjust it.

## Tech stack

Python, PyTorch, torchvision, Hugging Face Transformers, FastAPI, OpenCV, SciPy, pandas, matplotlib, plain JavaScript, HTML and CSS

## Project structure

```
app/
  api/main.py               FastAPI app that serves the frontend and the model endpoints
  backend/learning/         word list, shop scene and answer check
  backend/models/           image recognition (ResNet18) and speech recognition (NB-Whisper)
  frontend/                 the web app
training_and_testing/
  step1_data_collection.py  saves every 10th frame from the videos
  step2_data_cleaning.py    duplicates, cropping and blur filter
  step3_model_architecture.py
  step4_training.py
  step5_testing.py
  step6_compare_versions.py statistics (Levene, Shapiro-Wilk, t-test)
  results/                  plots and CSV files
```

## Run the app

You need Python 3.10 or newer, and a laptop with a webcam and a microphone.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r app/requirements.txt
python app/backend/models/low_code/download_model.py   # downloads NB-Whisper (about 1 GB) once
cd app
uvicorn api.main:app
```

Open http://localhost:8000 in your browser and allow camera and microphone access. The trained image model (`object_model.pt`) is included in the repo.

## Train and test the model yourself

```bash
pip install -r training_and_testing/requirements.txt
cd training_and_testing
```

Put the videos in `data/videos/<product>/` (one folder per product in `config.py`), then run `step1` to `step6` in order. Step 3 and step 6 can be run without the videos.

## Team

Made by [Wilhelm Ringstad](https://github.com/wilhelmringstad) and [Vetle Amundsen](https://github.com/amundsen03), students in the bachelor's programme *Artificial Intelligence – Development and Application* at INN. We worked on all parts of the project together and split the work about 50/50.

The backend, training and testing code is our own. The frontend was built with help from AI, based on our own Figma sketches, logo and user research.
