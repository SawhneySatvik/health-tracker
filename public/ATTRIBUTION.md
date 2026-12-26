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

## The letters (`public/fonts`)

Anek, © 2021 The Anek Project Authors, SIL Open Font License 1.1. The licence is in `public/fonts/OFL.txt`.

- Source: https://github.com/EkType/Anek

What we changed: one file for each script, with only the weights we use. The files in `public/fonts/names` hold only the letters of each language's own name.

## Hearing when you start to speak (`public/vad`)

- Silero VAD, MIT: https://github.com/snakers4/silero-vad
- vad-web, ISC: https://github.com/ricky0123/vad
- ONNX Runtime Web, MIT: https://github.com/microsoft/onnxruntime

## The numbers that roll

Number Flow, MIT: https://github.com/barvian/number-flow

## The code other people wrote

Next.js, React, three.js and Zod (MIT), Dexie (Apache 2.0). Everything else that comes with them is under MIT, ISC, BSD or Apache 2.0, with two exceptions that aren't sent to a browser: libvips (LGPL 3.0), which Next.js can use on a server to resize pictures, and the browser table caniuse-lite (CC Attribution 4.0), used while building. `pnpm licenses list --prod` gives the whole list.
