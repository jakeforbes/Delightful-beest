# Assets

Every art and audio file in the game, and where it came from. Only public-domain sources
(Bosch, Bruegel) or original work.

## In use

| What | Source | Licence |
|---|---|---|
| Wood, rust, egg, straw, ground, coat and hand textures | Painted in code (`src/render/textures.js`) | Original |
| `public/assets/stranger-face.png`: the stranger's face | Crop of the *Portrait of Hieronymus Bosch*, red and black chalk, Recueil d'Arras fol. 275 (Arras, Bibliothèque Municipale), c. 1550, attributed to Jacques Le Boucq. From Wikimedia Commons, "Jheronimus Bosch (cropped).jpg". Cropped square on the face, contrast stretched and sharpened, tinted from paper to skin tones (keeping a quarter of the red chalk), feathered into a grey hair colour and reduced to 128 × 128. Projected flat onto the head's front (`makeBoschHeadGeometry`). | Public domain |
| `public/assets/bruegel-face.png`: Bruegel's face (the stranger who wants the bag) | Crop of Pieter Bruegel the Elder, *The Painter and the Buyer* (also *The Painter and the Connoisseur*), pen and brown ink, c. 1565 (Vienna, Albertina), from a scan supplied by the developer. Cropped square on the face and beard, the pen lines thickened a little and contrast stretched, the ink tinted from paper to skin tones (the beard, the curls at the top and the sides to a greying brown), feathered at the edges to a flat hair colour and reduced to 128 × 128. Projected flat onto the head's front (`makeBruegelHeadGeometry`). | Public domain |
| The end of the world's models (`src/world/endmodels.js`): the ark, the Tower of Babel, the beasts two by two, the horse, the breaking wheel, the drum, the trowel; Eden's grass, flowers and trees, its meadow and the egg's glow (`src/world/eden.js`) | Modelled in code, original low-poly work after Bosch (the beasts of the left panel of *The Garden of Earthly Delights*) and Bruegel (*The Tower of Babel*, *The Procession to Calvary*, *The Triumph of Death*); nothing copied from the paintings | Original |
| All sound effects | Synthesised in code (`src/audio/sfx.js`) | Original |
| The minstrel's tune (`tubaRiff` in `src/audio/sfx.js`) | The main theme of Edvard Grieg, *In the Hall of the Mountain King* (1875), arranged as notes in code and synthesised | Public domain (composer died 1907) |
| The julafton's models (`src/world/julafton.js`): Santa hats, fir trees, the Lucia crown | Modelled in code | Original |
| "Staffan var en stalledräng" (the `staffan` tune in `src/audio/sfx.js`) | Traditional Swedish carol (the minor tune sung at Lucia), taken down by ear from a recording the developer supplied (Hurumbarna), arranged as notes in code and synthesised; the recording itself isn't used | Public domain (traditional) |
| "Sankta Lucia" (the `lucia` tune in `src/audio/sfx.js`) | Teodoro Cottrau, *Santa Lucia* (1849), as sung in the Swedish Lucia procession; notes after John Chambers's ABC transcription, arranged in code and synthesised | Public domain (composer died 1887) |
| "Tomtarnas julnatt" / "Midnatt råder" (the `midnatt` tune in `src/audio/sfx.js`) | Vilhelm Sefve-Svensson (1849–1929), 1898; taken down by ear from a recording the developer supplied, arranged in code and synthesised; the recording itself isn't used | Public domain |
| UnifrakturMaguntia font (title) | Google Fonts via `@fontsource/unifrakturmaguntia` | SIL Open Font License |
| IM Fell English font (text box) | Google Fonts via `@fontsource/im-fell-english` | SIL Open Font License |
| Press Start 2P font (the frog's "Nice shot!") | Google Fonts via `@fontsource/press-start-2p` | SIL Open Font License |

## Planned

- Texture crops from Hieronymus Bosch, *The Garden of Earthly Delights* (public domain), from
  high-resolution scans on Wikimedia Commons.
- Skeleton cut-outs from Pieter Bruegel the Elder, *The Triumph of Death* (public domain).
