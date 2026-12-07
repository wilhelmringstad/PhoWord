Run the app

1. python3 -m venv .venv
2. source .venv/bin/activate
3. pip install -r app/requirements.txt
4. python app/backend/models/low_code/download_model.py
5. cd app
6. uvicorn api.main:app
7. Open http://localhost:8000 in browser


Train and test

The videos are not included because they are too big. Our results are in training_and_testing/results.

1. pip install -r training_and_testing/requirements.txt
2. cd training_and_testing
3. Put the videos in data/videos/<product>/ (one folder per product in config.py)
4. Run step1 to step6 in order
5. Check results for output

Step 3 and step 6 can be run without the videos.