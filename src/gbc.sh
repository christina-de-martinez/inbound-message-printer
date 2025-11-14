#!/usr/bin/env bash
#
# $1: Input File
# $2: Output File
# $3: Print Option, either one of: ['print', 'digital']

INPUT_FILE="$1"
OUTPUT_FILE="$2"
PRINT_OPTION="$3"

# The 'digital' dither config is near-identical to how the actual
# Game Boy Camera renders.
dither_config="o8x8,4"
if [[ "$PRINT_OPTION" = "print" ]]; then
  # This is increased resolution to offset the additional
  # layer of dithering that will have to occur when this
  # gets sent off to our printer.
  dither_config="o2x2,16"
fi

# We convert our image to a black and white image of the correct
# size. The image will be resized to 320px width while maintaining
# its aspect ratio. If the height exceeds 1000px, it will be truncated
# to 1000px and centered.
magick "$INPUT_FILE" \
  -resize "320x" \
  -gravity center \
  -crop "320x1000+0+0" \
  +repage \
  -colorspace Gray \
  -brightness-contrast 0x40 \
  -ordered-dither "$dither_config" \
  -scale 200% \
  "$OUTPUT_FILE"
