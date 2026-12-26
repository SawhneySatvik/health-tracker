// Brings in the public-domain (CC0) body data, outside the repository, and checks every file's fingerprint.
//   node tools/body/fetch.mjs <folder>
// Only data files are on this list. The project's program code has another licence and is never fetched or read.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const FROM = "https://raw.githubusercontent.com/makehumancommunity/mpfb2/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data";
const FILES = {
  "3dobjs/base.obj": "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c",
  "mesh_metadata/basemesh_vertex_groups.json": "8cb1417bc55ae5ec8aa99f90734e81ed5fbb556511ff6a2c00e0534b70911444",
  "rigs/standard/rig.game_engine.json": "b324ddb4b707721c19630bfadb87c3e3b38eed3b6e4590bb3cead43ea918f799",
  "rigs/standard/weights.game_engine.json": "9f4a773e74ce5ba08415b4f30070338e9f75bae5971b5075b10cd6b9caa58473",
  "targets/arms/measure-lowerarm-length-decr.target.gz": "c2ebdaf38b9fedc6db399039d95303adc6bc7614f007416f4ace0b573ecfd4c2",
  "targets/arms/measure-lowerarm-length-incr.target.gz": "d725e5b7a35dad30a2a68fae52ea0efad72ed8ac77b186409a2cdc59d3e2368d",
  "targets/arms/measure-upperarm-circ-decr.target.gz": "0f915952a09af9e7fc534c753dc5d57076425d459bf3771afcf56d8f64fb78b1",
  "targets/arms/measure-upperarm-circ-incr.target.gz": "fb7eafc4c8887700b7091a1bbdf402e47c768f4589e1cf50bc2976e6379f406f",
  "targets/arms/measure-upperarm-length-decr.target.gz": "8f9b7a3494ce54b7560c10cf2ae5b350752a56c6918e28230b9035d43b139afc",
  "targets/arms/measure-upperarm-length-incr.target.gz": "72890d3448778f6d25e3c9abd540582ad36598a832c28fd0b1e16073b1b3f962",
  "targets/breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target.gz": "70e67e082034a80cb6a88abac95d6e11d305f769c98f2d70374dea97fa98c604",
  "targets/head/head-fat-decr.target.gz": "6ef17a5ba87b23aa11746ac8c539fef70be5a8f89cae4abb2c2f3f32a9c6cc57",
  "targets/head/head-fat-incr.target.gz": "28494dfd84ee8677000ef0a8d8e3b38dff0674d16c54103997b7bbe0de943a1a",
  "targets/head/head-scale-vert-decr.target.gz": "64e86d59a469eeeb0201026880bcd6ebb0cbd590a74b179f58efa879b3772f6c",
  "targets/head/head-scale-vert-incr.target.gz": "be8b270ec67817578128396433d6e8ab9d530c9d81ea21db92cd1b9627a8110b",
  "targets/legs/measure-calf-circ-decr.target.gz": "1781b4f0b61f1b92cd5b666aef189dc2ec42dcba43d57c23d707bda2b0c77edf",
  "targets/legs/measure-calf-circ-incr.target.gz": "f8501849f3d41a66d80dced86c6a50f30064e657fb86cac203f2584450fd5eda",
  "targets/legs/measure-lowerleg-height-decr.target.gz": "f9dfdad1d34966804da611eeccad4aace5e03fec3006eef58ba40148a1a93054",
  "targets/legs/measure-lowerleg-height-incr.target.gz": "82a085a996d2c5a7fd9e44e0333801127992edee9aae7fdac5f17e1f6522a635",
  "targets/legs/measure-thigh-circ-decr.target.gz": "c2d3443faab27d443dc7396e118837ea1da587bb81875fa8cdc20dc7721d62bd",
  "targets/legs/measure-thigh-circ-incr.target.gz": "4647cb6dae7ed984712e81c5b394cfa545ca6a27d938903ba6cca1b410450cc1",
  "targets/legs/measure-upperleg-height-decr.target.gz": "a0a5390594d3f33fc9f3688af6323e50fbe358bcb46ca5363f24b3fcdea23d07",
  "targets/legs/measure-upperleg-height-incr.target.gz": "97b2de6960da43cdcce12d5139db868d96764faba6c8ba454635789b423d8180",
  "targets/macrodetails/african-female-young.target.gz": "1147ae55ecb0f66bade3f45176b3af187e265878322db172ad1090e9f3108e84",
  "targets/macrodetails/african-male-young.target.gz": "05ed84d6df36e788cdfa8da0be15376850524b960cf2f17f3e592b9cf7d21c85",
  "targets/macrodetails/asian-female-young.target.gz": "ee17da733288434e5b6fa120497f1fa6e72bf7faad5d694b0431d7275139170d",
  "targets/macrodetails/asian-male-young.target.gz": "0928ed8b9f08f60afb9884cf9e9f33a939ed3a85d7f136de9ccc88a76981d6d7",
  "targets/macrodetails/caucasian-female-young.target.gz": "e9d6212373ac5f1e2c596fa145e363385f4d169c3c6c88ede3bab93b681af041",
  "targets/macrodetails/caucasian-male-young.target.gz": "ffe69537e53148edff2776204ba48cf3bf1f3cbc72966592c8a562ab80b07333",
  "targets/macrodetails/height/female-young-averagemuscle-averageweight-maxheight.target.gz": "fd692c1dc10a8b1d791436bb034e1f1cfcb18bee722e9f5df07656553dec4116",
  "targets/macrodetails/height/female-young-averagemuscle-averageweight-minheight.target.gz": "74ac00a058c43d5779169897234ed90cf3570ece15b13f1497afee68527c2504",
  "targets/macrodetails/universal-female-young-averagemuscle-averageweight.target.gz": "30046c85a461249824548d5319d74c16392842a1ee00ca9a4485ea3eeb06e2e8",
  "targets/macrodetails/universal-female-young-averagemuscle-maxweight.target.gz": "eaec00c7fe67738765170b94648e6cdf1078ff15a2c0f745645750eb6fef45bf",
  "targets/macrodetails/universal-female-young-averagemuscle-minweight.target.gz": "5c65527e5d6e83b98ffa3da5bd61372eff70f89e95585bdacd0e3f70e48062aa",
  "targets/macrodetails/universal-female-young-maxmuscle-averageweight.target.gz": "b1b77fc23f47ebe4a47b14651aadcedf44b2d9c2a1323fbda396952b98632627",
  "targets/macrodetails/universal-female-young-maxmuscle-maxweight.target.gz": "6a36ca389bd4ba5e2efe1f885d493e19096cd12d2ae7c810add715f6d9fff0f2",
  "targets/macrodetails/universal-female-young-minmuscle-averageweight.target.gz": "2d939513053fb4a58b6752457c00419c0a2b6a658f0f034dc079d59e19931627",
  "targets/macrodetails/universal-male-young-averagemuscle-averageweight.target.gz": "e814651195c53971503d9823d6841216718a561951ef064f81d132297f4fa494",
  "targets/macrodetails/universal-male-young-averagemuscle-maxweight.target.gz": "13b79074ecf00a0d028495a51865ae9e86c06b5801b6a614257b455ffbec7d10",
  "targets/macrodetails/universal-male-young-averagemuscle-minweight.target.gz": "e4a993057e265088e082ee2aeccc860505e759b27251dc63a78314e1f8c78a16",
  "targets/macrodetails/universal-male-young-maxmuscle-averageweight.target.gz": "833caafc302bd9306de494f32ee1bc51d3a2e6641183329b031ac06ef0f4277e",
  "targets/macrodetails/universal-male-young-maxmuscle-maxweight.target.gz": "4c88d7850d64ae8a455bd375755769a2153cce98a7e0b1acce6fa0454083d14d",
  "targets/macrodetails/universal-male-young-minmuscle-averageweight.target.gz": "d1c0a768f42219e9630f08805939510efbe2a390b451fa52cc575205bc761d7e",
  "targets/neck/measure-neck-circ-decr.target.gz": "dd21174568f6b9c5914cf7978ab046cd15425f5d5feb853fa281c39c2a59c21d",
  "targets/neck/measure-neck-circ-incr.target.gz": "17c6cd87a9de589706ea5fc3047aead3e28d1d7ffdd13788ef7546cdb7df741e",
  "targets/torso/measure-hips-circ-decr.target.gz": "326177958c09515f4c3612e270eb4a9e7670289a6c5de3a2c6ca6557aafd3c7b",
  "targets/torso/measure-hips-circ-incr.target.gz": "fe642001634d6c63080e0d75d8d835aeb406f04ee8e7ec3eaf7a6f085c8dd9db",
  "targets/torso/measure-shoulder-dist-decr.target.gz": "6eef8cfafd4021579645565040f14113b5156d6c1d9069d39c76b732527a1709",
  "targets/torso/measure-shoulder-dist-incr.target.gz": "d9508362063fee6f697bee2d7204cb6a799d9711fb2436f93f781242a104494f",
  "targets/torso/measure-waist-circ-decr.target.gz": "be10c1d44a229f1faf302f7d51f45a0146e70a1912d3f9022c0ce5a3761ebb88",
  "targets/torso/measure-waist-circ-incr.target.gz": "dcbca91a872f64c9015ecc3473a6769e2ccbb2ad551dce1a7692d277a88d39a1",
};

const to = process.argv[2];
if (!to) { console.error("Say where to put the files: node tools/body/fetch.mjs <folder>"); process.exit(1); }
const print = (bytes) => createHash("sha256").update(bytes).digest("hex");
let fetched = 0;
for (const [name, want] of Object.entries(FILES)) {
  const file = join(to, name);
  if (existsSync(file) && print(readFileSync(file)) === want) continue;
  const answer = await fetch(`${FROM}/${name}`);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  if (print(bytes) !== want) throw new Error(`${name} is not the file we chose. Its fingerprint is ${print(bytes)}`);
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, bytes); fetched++;
}
console.log(`${Object.keys(FILES).length} files in place, ${fetched} fetched`);
