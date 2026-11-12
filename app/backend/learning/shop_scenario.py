from backend.learning.vocabulary import get_word


def get_scenario(object_name):
    word = get_word(object_name)
    if word is None:
        return None

    steps = [
        {
            "cashier": "Hei!",
            "cashier_english": "Hi!",
            "expected": "Hei!",
            "expected_english": "Hi!",
        },
        {
            "cashier": "Hva skal du ha?",
            "cashier_english": "What would you like?",
            "expected": word["sentence"],
            "expected_english": word["sentence_english"],
        },
        {
            "cashier": "Trenger du pose?",
            "cashier_english": "Do you need a bag?",
            "expected": "Nei takk.",
            "expected_english": "No thanks.",
        },
        {
            "cashier": "Det blir tjue kroner.",
            "cashier_english": "That will be twenty kroner.",
            "expected": "Takk, ha det!",
            "expected_english": "Thanks, bye!",
        },
    ]
    return {"steps": steps}