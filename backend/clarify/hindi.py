"""Hindi in both scripts: "nahi chahiye" and "नहीं चाहिए". Words that are also common English words are left out."""

import re

# A Hindi letter can be followed by a vowel sign, which Python does not count as part of a word.
LETTER = r"[\w\u0900-\u0963\u0971-\u097f]"
_DOTTED = {"क": "\u0958", "ख": "\u0959", "ग": "\u095a", "ज": "\u095b", "ड": "\u095c", "ढ": "\u095d", "फ": "\u095e"}


def script(words: str) -> str:
    """A pattern for whole Hindi words. People type ज़ and ज for the same word, so the dot is optional."""
    letters = "".join(f"(?:{c}\u093c?|{_DOTTED[c]})" if c in _DOTTED else c for c in words)
    return rf"(?<!{LETTER})(?:{letters})(?!{LETTER})"


def either(latin: str, hindi: str) -> str:
    return rf"\b(?:{latin})\b|{script(hindi)}"


NAHI = r"n[ae]?h[ie]+n?"
NO = either(rf"{NAHI}|(?-i:bina)|mat (?:kar|daal|dal|rakh|laga|bana|use)\w*", "नहीं|नही|मत|बिना")
DOUBT = either(
    rf"shaya?d|lag ?bhag|takriban|(?:kareeb|karib)(?=\s+\W?\d)|agar (?:possible|ho sake)|ho sake|ho sak(?:ta|ti) (?:hai|he)"
    rf"|(?:pakka|pata|tay|decide|final|sure) {NAHI}|soch(?:enge| rah[ei])|dekh(?:enge|te hain?|te he)|ac+h+(?:ch+)?a (?:rahega|hoga|lagega)",
    "शायद|लगभग|करीब|तकरीबन|हो सके|हो सकता है|हो सकती है|(?:पक्का|पता|तय|फाइनल) नहीं|सोचेंगे|सोच रहे|सोच रहा|सोच रही|देखेंगे|देखते हैं"
    "|अच्छा (?:रहेगा|होगा|लगेगा)",
)
CONDITION = either(
    r"agar (?:budget|time|paisa|paise|mahanga|mehnga|sasta|price|cost)", "अगर (?:बजट|समय|टाइम|पैसे|पैसा|महंगा|सस्ता|कीमत)"
)
LATER = either(r"baad (?:mein|me|main|mai|m)|agle phase|aage chal ?kar", "बाद में|अगले चरण|आगे चलकर")
PAST = either(
    r"(?:purani|puraani|pehle wali|abhi wali) (?:web ?)?(?:site|app|shop|dukaa?n)", "(?:पुरानी|पहले वाली|अभी वाली) (?:वेबसाइट|साइट|ऐप|दुकान)"
)
TOO_MUCH = either(r"(?:bahut|kaafi) (?:zyada|jyada|mehnga|mahanga)|(?:zyada|jyada) (?:hai|he|ho)", "(?:बहुत|काफी) (?:ज्यादा|महंगा)|ज्यादा है")
NEW_CLAUSE = either(r"lekin|magar|kyunki|aap|hum|mujhe|sirf|bas", "लेकिन|मगर|पर|क्योंकि|आप|हम|मुझे|मैं|सिर्फ|बस")
QUESTION = rf"(?:kya|kitn[aei]|kab|kaise|kaun|kahan)\b|{script('क्या|कितना|कितने|कितनी|कब|कैसे|कौन|कहाँ|कहां')}"
AND = either("aur|lekin", "और|लेकिन")
OR = rf"ya|{script('या')}"

# Vague words, by subject.
STYLE = r"ac+h+(?:ch+)?[ai](?!\s*[,.!]| (?:rahega|hoga|lagega))|(?-i:sundar)|badh?iya|shaa?ndaa?r|mast|saaf suthr[ai]"
STYLE_HINDI = "अच्छा|अच्छी|सुंदर|सुन्दर|बढिया|शानदार|मॉडर्न|सिंपल|साधारण|आधुनिक|प्रोफेशनल"
TIME = "jaldi|jald|turant|jald se jald"
TIME_HINDI = "जल्दी|जल्द|तुरंत|फौरन"
COST = r"sast[aie]|kam (?:budget|paise|price|daam)"
COST_HINDI = "सस्ता|सस्ती|सस्ते|कम (?:बजट|पैसे|दाम)"
SCOPE = r"wagai?rah?|vagai?rah?|vagera|kuch(?= (?:pages?|photos?|features?|products?))"
SCOPE_HINDI = "वगैरह|वगैरा|आदि|इत्यादि"
LIKE = r"jais[aie](?= (?:site|website|app|page|design))|(?<=site )jais[aie]|(?<=website )jais[aie]|(?<=app )jais[aie]"
LIKE_HINDI = "जैसा|जैसी"

FILLER = frozenset(
    """hai hain he ho hu hun hoon tha thi the ka ke ki ko se mein mai mujhe mera meri mere hum hume humein hamara hamari hamare aap aapka
    aapki ji aur bhi to toh ye yeh wo woh is us iska uska ek liye chahiye chaiye karna karo kar kare karein dena dijiye bas namaste
    namaskar dhanyavad shukriya haan han theek thik accha acha bhai sir wala wali apni apna apne par pe sab jo
    है हैं हूं हूँ हो था थी थे का के की को से में मैं मुझे मेरा मेरी मेरे हम हमें हमारा हमारी हमारे आप आपका आपकी जी और भी तो ये यह वो वह इस उस एक
    लिए चाहिए करना करो कर करें देना दीजिए बस नमस्ते नमस्कार धन्यवाद शुक्रिया हाँ हां ठीक भाई सर वाला वाली अपनी अपना अपने पर सब जो""".split()
)

# ---- Numbers, dates and money, in the English words that rules.py already understands ----

_WORDS = [
    (either(r"hazaa?r|hajaa?r", "हजार"), "thousand"),
    (script("लाख"), "lakh"),
    (script("करोड"), "crore"),
    (either(r"rupa(?:y|iy)[ae]?|rupa[ye]e|rupiya|rupee", "रुपये|रुपए|रुपया|रुपयों|रु"), "rupees"),
    *(
        (either(latin, hindi), english)
        for english, latin, hindi in [
            ("January", "janvari|janwari", "जनवरी"), ("February", "farvari|farwari", "फरवरी"), ("March", "maarch", "मार्च"),
            ("April", "aprail", "अप्रैल"), ("May", "mayi", "मई"), ("June", "joon", "जून"), ("July", "julai", "जुलाई"),
            ("August", "agast", "अगस्त"), ("September", "sitambar", "सितंबर|सितम्बर"), ("October", "aktubar", "अक्टूबर|अक्तूबर"),
            ("November", "navambar", "नवंबर|नवम्बर"), ("December", "disambar", "दिसंबर|दिसम्बर"),
            ("Monday", "som[vw]aa?r", "सोमवार"), ("Tuesday", "mangal[vw]aa?r", "मंगलवार"), ("Wednesday", "budh[vw]aa?r", "बुधवार"),
            ("Thursday", "guru[vw]aa?r|veer[vw]aa?r", "गुरुवार|गुरूवार"), ("Friday", "shukra?[vw]aa?r", "शुक्रवार"),
            ("Saturday", "shani[vw]aa?r", "शनिवार"), ("Sunday", "ravi[vw]aa?r|it[vw]aa?r", "रविवार|इतवार"),
        ]
    ),
]  # fmt: skip
_ENGLISH = [(re.compile(pattern, re.I), f" {english} ") for pattern, english in _WORDS]


def plain(text: str) -> str:
    """The same text with Hindi months, weekdays, rupees and scales in English. Only for reading values: letters move."""
    for pattern, english in _ENGLISH:
        text = pattern.sub(english, text)
    return text


_COUNT = {
    "teen": 3, "chaar": 4, "char": 4, "paanch": 5, "panch": 5, "chhe": 6, "chhah": 6, "saat": 7, "aath": 8, "nau": 9, "das": 10,
    "barah": 12, "pandrah": 15, "bees": 20, "pachees": 25, "pachis": 25, "tees": 30, "chalis": 40, "chaalis": 40, "pachas": 50,
    "pachaas": 50, "sattar": 70, "assi": 80, "nabbe": 90, "sau": 100, "dedh": 1.5, "dhai": 2.5, "dhaai": 2.5,
    "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "बारह": 12,
    "पंद्रह": 15, "पन्द्रह": 15, "बीस": 20, "पच्चीस": 25, "तीस": 30, "चालीस": 40, "पचास": 50, "साठ": 60, "सत्तर": 70, "अस्सी": 80,
    "नब्बे": 90, "सौ": 100, "डेढ": 1.5, "ढाई": 2.5,
}  # fmt: skip
_SCALE = {"thousand": 1_000, "lakh": 100_000, "crore": 10_000_000}
_COUNTED = re.compile(rf"(?<!{LETTER})({LETTER}+)(?:\s+(thousand|lakh|crore))?(?!{LETTER})", re.I)
_HINDI = re.compile(either(r"chahiye|chaiye|hai|hain|mein|mujhe|humein|karna|tak|aur|liye|ke|ki|ka", "है|हैं|चाहिए|में|तक|और|लिए|के|की|का"), re.I)


def counts_in(quote: str) -> set[float]:
    """Hindi number words in a client's quote. Never used on our own English, where "do" and "char" mean something else."""
    text = plain(quote).replace("\u093c", "")
    found = set()
    for m in _COUNTED.finditer(text):
        word = m.group(1).lower()
        value = 2 if word == "do" and (m.group(2) or _HINDI.search(text)) else _COUNT.get(word)
        if value:
            found.add(float(value) * _SCALE.get((m.group(2) or "").lower(), 1))
    return found
