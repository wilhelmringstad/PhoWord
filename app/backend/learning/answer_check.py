import string
from difflib import get_close_matches


def clean(text):
    text = text.lower()
    for character in string.punctuation:
        text = text.replace(character, "")
    return text.split()


def check_answer(heard, expected):
    heard_words = clean(heard)
    expected_words = clean(expected)

    wrong_words = []
    #word counts as right if it is 90% the same
    for word in expected_words:
        if not get_close_matches(word, heard_words, n=1, cutoff=0.9):
            wrong_words.append(word)

    correct = len(wrong_words) == 0
    if correct:
        feedback = "Bra! That was right."
    else:
        feedback = "Almost! Check this word: " + ", ".join(wrong_words)

    return {"heard": heard, "correct": correct, "wrong_words": wrong_words, "feedback": feedback}