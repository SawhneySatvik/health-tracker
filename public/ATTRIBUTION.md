# What Taal is made with

The same list, shorter, is on the page `/credits`.

## The body in the pictures and films (`public/places`)

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- Licence: https://creativecommons.org/licenses/by/4.0/
- Dataset: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- Licence page: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
- Paper: Mitsuhashi et al. (2009), BodyParts3D: 3D structure database for anatomical concepts. https://doi.org/10.1093/nar/gkn613
- Converted and simplified meshes: https://github.com/ashemag/human-atlas (code under the MIT licence, data under the licence above)

What we changed: we made one figure that can bend out of the skin, muscles and bones, turned it into grains, gave it hair and shorts, and filmed it in places we drew ourselves. The pictures and films with this body are adapted from BodyParts3D and are shared under the same licence, CC Attribution 4.0 International. The thali has no body in it and is our own drawing.

The body is one adult man. It is not a medical model.

## The body that moves (`public/body`)

MakeHuman body data from MPFB, given to everyone under CC0 1.0.

- Data: https://github.com/makehumancommunity/mpfb2
- Licence: https://creativecommons.org/publicdomain/zero/1.0/

What we changed: `tools/body` puts the shapes together, adds clothes and hair, and packs the result small. Only data files are used, none of the project's program code.

The two stills of a lunge on the first page (`public/places/lunge-day.avif` and `lunge-night.avif`) show this body and not the one above.

## The motion of 42 movements (`content/moves`)

The key poses of the forward lunge and 41 other movements started from the open library talktofit-3d-exercises, read at commit `f28f0b3`. Only the motion was used, turned into our own joint angles, corrected and checked on our own bodies. Its bodies, equipment, pictures and texts are not in Taal.

- Library: https://github.com/cihataykas/talktofit-3d-exercises
- Some clips were compared with the corrected ones in its pull request 9.

```text
MIT License

Copyright (c) 2026 Mustafa Cihat Aykaş

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## The letters (`public/fonts`)

Anek, © 2021 The Anek Project Authors, SIL Open Font License 1.1. The licence is in `public/fonts/OFL.txt`.

- Source: https://github.com/EkType/Anek

What we changed: one file for each script, with only the weights we use. The files in `public/fonts/names` hold only the letters of each language's own name, and those in `public/fonts/line` only the letters of the one line that the first page says in every language.

## Hearing when you start to speak (`public/vad`)

- Silero VAD, MIT: https://github.com/snakers4/silero-vad
- vad-web, ISC: https://github.com/ricky0123/vad
- ONNX Runtime Web, MIT: https://github.com/microsoft/onnxruntime

## Finding a body in the picture (`public/sight`)

Only there when the camera part is switched on. Copied unchanged by `scripts/sight.mjs`, with their licence and notice beside them.

- MediaPipe Tasks Vision 1.5.0, © The MediaPipe Authors, Apache 2.0: https://github.com/google-ai-edge/mediapipe
- Pose Landmarker (lite), the model, by Google, Apache 2.0: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
- Licence: https://www.apache.org/licenses/LICENSE-2.0

## The numbers that roll

Number Flow, MIT: https://github.com/barvian/number-flow

## The code other people wrote

Next.js, React, three.js and Zod (MIT), Dexie (Apache 2.0). Everything else that comes with them is under MIT, ISC, BSD or Apache 2.0, with two exceptions that aren't sent to a browser: libvips (LGPL 3.0), which Next.js can use on a server to resize pictures, and the browser table caniuse-lite (CC Attribution 4.0), used while building. `pnpm licenses list --prod` gives the whole list.
