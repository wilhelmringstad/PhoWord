from fastapi import FastAPI, File, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from backend.learning.vocabulary import get_all_words, get_word
from backend.learning.shop_scenario import get_scenario
from backend.learning.answer_check import check_answer
from backend.models.programmed.object_recognition import recognize
from backend.models.low_code.speech_recognition import transcribe

#under 0.6 the model is not sure
SURE_LIMIT = 0.6

app = FastAPI()


@app.post("/recognize")
def recognize_object(image: bytes = File()):
    results = recognize(image)

    #list is sorted, first one is the best guess
    best = results[0]
    second = results[1]
    third = results[2]

    word = get_word(best["object"])
    second_word = get_word(second["object"])
    third_word = get_word(third["object"])

    sure = False
    if best["confidence"] >= SURE_LIMIT:
        sure = True

    answer = {
        "object": best["object"],
        "norwegian": word["norwegian"],
        "english": word["english"],
        "sentence": word["sentence"],
        "sentence_english": word["sentence_english"],
        "confidence": best["confidence"],
        "sure": sure,
        "alternatives": [
            {"object": second["object"], "norwegian": second_word["norwegian"], "confidence": second["confidence"]},
            {"object": third["object"], "norwegian": third_word["norwegian"], "confidence": third["confidence"]},
        ],
    }
    return answer


@app.get("/words")
def words():
    return get_all_words()


@app.get("/scenario")
def scenario(object_name: str):
    result = get_scenario(object_name)
    if result is None:
        raise HTTPException(status_code=404, detail="Unknown object")
    return result


@app.post("/check-text")
def check_text(expected: str = Form(), text: str = Form()):
    return check_answer(text, expected)


@app.post("/check-audio")
def check_audio(expected: str = Form(), audio: bytes = File()):
    heard = transcribe(audio)
    return check_answer(heard, expected)


app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")