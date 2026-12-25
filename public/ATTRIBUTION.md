# Where the body comes from

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- Licence: https://creativecommons.org/licenses/by/4.0/
- Dataset: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- Licence page: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
- Paper: Mitsuhashi et al. (2009), BodyParts3D: 3D structure database for anatomical concepts. https://doi.org/10.1093/nar/gkn613
- Converted and simplified meshes: https://github.com/ashemag/human-atlas (code under the MIT licence, data under the licence above)

## What we changed

`scripts/sample-body.mjs` picks about 108,000 points on the surfaces of the skin, bones, muscles, heart, airways and brain, sorts them into 22 groups, and gives each one a direction to drift in. The points are gathered into lines to suggest muscle fibres. Those lines are an artistic simplification, not measured fibre directions.

**The abs and lats are not from BodyParts3D.** The dataset has no rectus abdominis and no latissimus dorsi. We placed those points by rule, just under the skin.

`body.bin` and `body.json` are adapted from BodyParts3D and are shared under the same licence, CC Attribution 4.0 International.

## What it is not

It is one adult male body. It is not a medical model.
