import os
import json

WORDS_FILE = os.path.join(os.path.dirname(__file__), "words.json")

with open(WORDS_FILE, encoding="utf-8") as file:
    WORDS = json.load(file)


def get_all_words():
    return WORDS


def get_word(object_name):
    for word in WORDS:
        if word["object"] == object_name:
            return word
    return None