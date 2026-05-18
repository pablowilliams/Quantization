# Quantization

An interactive monograph on lossy image compression. A single long-form page that develops the subject from perceptual redundancy through the discrete cosine transform to the artifacts of the JPEG pipeline, with five live figures and a literature review.

**Live:** https://pablowilliams.github.io/Quantization/

## What is here

Nine sections on one continuous-scroll page:

1. Why an image is large — lossless against lossy, and the entropy bound
2. Colour, brightness and the eye — luma, chroma and chroma subsampling
3. **A history of image compression: a literature review** — Shannon, Huffman, Lempel-Ziv, the discrete cosine transform, the JPEG standard, wavelets and JPEG 2000, the video-derived formats, and learned compression; each traced to the limitation it answered
4. The discrete cosine transform — the eight-by-eight basis functions
5. One block through the pipeline
6. Quantization — the single lossy step, the quantization table, the quality control
7. The zig-zag scan and entropy coding
8. A whole image, and its artifacts — blocking and ringing
9. Conclusion

Five interactive figures run a genuine eight-by-eight discrete cosine transform, the standard JPEG luminance quantization table, and the inverse transform, on procedurally generated images. The loss shown is the loss the method actually produces. Ten references.

## Accessibility

Built to WCAG 2.2 AA, with an accessibility pattern set produced ahead of writing the code.

- Each figure is a `<canvas role="img">` with an accessible name and description that updates as the reader interacts.
- Controls are native labelled sliders, native buttons, and keyboard-operated `radiogroup`s; one figure carries a keyboard-steppable scan.
- One `role="status"` region per figure announces results, debounced.
- A reading-progress bar is decorative and marked `aria-hidden`; the table of contents uses in-page anchor links and a correct heading outline.
- All text meets 4.5:1 contrast; controls and focus indicators meet 3:1. Light and dark themes both verified.

## Stack

Vanilla HTML, CSS and JavaScript. No build step, no frameworks, no dependencies. One stylesheet and one engine (`app.js`) holding the discrete cosine transform, the JPEG quantization table, the procedural image generators, and the five figures.

## Run locally

```bash
git clone https://github.com/pablowilliams/Quantization.git
cd Quantization
open index.html
```

## Sources

The literature review cites ten works; full details are in the References section of the page. The principal sources are Shannon (1948), Huffman (1952), Ahmed, Natarajan and Rao (1974), Wallace (1992) on the JPEG standard, Mallat (1989) on the wavelet representation, and Ballé, Laparra and Simoncelli (2017) on learned compression.
