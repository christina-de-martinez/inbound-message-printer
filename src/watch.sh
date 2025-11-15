#!/usr/bin/env bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME_BOY_PRINTER="$SCRIPT_DIR/gbp.sh"
GAME_BOY_CAMERA="$SCRIPT_DIR/gbc.sh"
INPUT_DIR="$SCRIPT_DIR/../input"
PROCESSED_DIR="$SCRIPT_DIR/../processed"
OUTPUT_DIR="$SCRIPT_DIR/../output"

process_photo() {
  local input_file="$1"
  local print_file="$OUTPUT_DIR/print.$(basename $input_file)"
  local digital_file="$OUTPUT_DIR/$(basename $input_file)"

  # Create a print file, and print it out
  "$GAME_BOY_CAMERA" "$input_file" "$print_file" "print"
  "$GAME_BOY_PRINTER" "$print_file"
  rm "$print_file"

  # Create a digital format to save in the output dir
  "$GAME_BOY_CAMERA" "$input_file" "$digital_file" "digital"

  # Moves the file out of the input dir so it is not processed again
  mv "$input_file" "$PROCESSED_DIR"
}

# Function to convert image to JPG if needed
convert_to_jpg() {
  local input_file="$1"
  local output_file="${input_file%.*}.jpg"
  
  # Check if file needs conversion
  local ext="${input_file##*.}"
  # Convert to lowercase (compatible with older bash)
  ext=$(echo "$ext" | tr '[:upper:]' '[:lower:]')
  
  if [[ "$ext" != "jpg" && "$ext" != "jpeg" ]]; then
    echo "Converting $input_file to JPG..."
    # Use ImageMagick to convert
    if command -v magick &> /dev/null; then
      magick "$input_file" -flatten -quality 95 "$output_file" && rm "$input_file"
    elif command -v convert &> /dev/null; then
      convert "$input_file" -flatten -quality 95 "$output_file" && rm "$input_file"
    else
      echo "Warning: ImageMagick not found. Cannot convert $input_file"
      return 1
    fi
    echo "$output_file"
  else
    echo "$input_file"
  fi
}

# Start the watcher
while true
do
	for file in "$INPUT_DIR/"*
	do
		# Skip if it's a directory or doesn't exist
		[[ ! -f "$file" ]] && continue
		
		# Get file extension
		local ext="${file##*.}"
		# Convert to lowercase (compatible with older bash)
		ext=$(echo "$ext" | tr '[:upper:]' '[:lower:]')
		
		# Process image files (jpg, jpeg, png, heic, etc.)
		if [[ "$ext" == "jpg" || "$ext" == "jpeg" || "$ext" == "png" || "$ext" == "heic" || "$ext" == "heif" ]]; then
			# Convert to JPG if needed
			local jpg_file=$(convert_to_jpg "$file")
			if [[ -n "$jpg_file" && -f "$jpg_file" ]]; then
				process_photo "$jpg_file"
			fi
  		fi
	done
	sleep .1
done
