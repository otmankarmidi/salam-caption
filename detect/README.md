# Salam Detect (test version)

A web page that listens to a recitation of the Quran and finds the ayahs, the stops and the time of every word. It runs in the browser; the recording is never uploaded. It saves SRT captions and a JSON file for Quran Caption.

**Notice.** This Quranic Teacher is an artificial-intelligence model that may make mistakes. It is intended for assistance only and must not be relied upon. It is not a replacement for a proficient, authorized teacher, because the Quran is only received through oral transmission (mushafahah).

**تنبيه.** هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.

## Made with

- [Quran Muaalem](https://huggingface.co/obadx/muaalem-fastconformer-base-v1) by obadx, under the Quran Muaalem License 1.1 (see `licenses/`). The page gets the model from Hugging Face; it is not kept here.
- [quran-transcript](https://github.com/obadx/quran-transcript) (MIT) for the sounds of each word, from the text of [Tanzil](https://tanzil.net).
- [zonetecde/QuranCaption](https://github.com/zonetecde/QuranCaption) (CC BY-NC 4.0) for the printed text of the ayahs.
- [LiteRT.js](https://github.com/google-ai-edge/LiteRT) 2.6.0 by Google (Apache 2.0, see `litert/LICENSE.txt`). Changed here: the address of one import in `index.js`, and the `.wasm` files are packed with gzip.
