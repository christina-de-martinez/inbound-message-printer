setup-env:
	$(MAKE) -C src/esc-pos-image

watch: setup-env
	source .env && ./src/watch.sh

capture:
	source .env && ./src/webcam-capture.sh

webhook:
	npm start

install:
	npm install
	$(MAKE) setup-env
