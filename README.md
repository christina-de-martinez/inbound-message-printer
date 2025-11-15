# Inbound Message Printer

Based off of [gameboy-camera-printer by Brandon Romano](https://github.com/BrandonRomano/gameboy-camera-printer).

When friends send an email to your Resend inbound email address, parse the attachments and receive a printout of the image they sent you.

|                                                  Input                                                   |                                              Digital Output                                              |                                               Print Output                                               |
| :------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: |
| <img src="https://github.com/user-attachments/assets/ba53211a-5e34-47a6-845a-dc5a9ee4e986" height="250"> | <img src="https://github.com/user-attachments/assets/d3dc1c9a-6648-438a-8988-fbe8f67a2598" height="250"> | <img src="https://github.com/user-attachments/assets/5c96eaa7-60d6-4110-9759-3c1f6e4077c5" height="250"> |

## Usage

### Option 1: Webhook Server (Recommended for Email Integration)

This setup allows you to receive emails via Resend Inbound and automatically process attached images.

```sh
# Install system dependencies
brew install imagemagick imagesnap

# Install Node.js dependencies
npm install

# Set up environment variables
# Create a .env file with:
# RESEND_API_KEY=re_xxxxxxxxx
# PORT=3000 (optional, defaults to 3000)
# GBCP_PRINTER_NAME=your_printer_name
# GBCP_PRINTER_WIDTH_PX=512
# GBCP_PRINTER_WIDTH_COLUMNS=48
# GBCP_PRINT_DESCRIPTION=Your description
# GBCP_PRINTER_LINE_PADDING=3

# Start the webhook server
npm start

# In a separate terminal, start the watch script to process images
make watch
```

Then configure your Resend Inbound webhook to point to `http://your-server:3000/webhook` (or use a service like ngrok for local development).

### Option 2: Local File Watching

```sh
# Install dependencies
brew install imagemagick imagesnap
# Copy the `.env.sample` file & modify the values in the `.env` file.
cp .env.sample .env && $EDITOR .env
# To start the script
make watch
```

The script will begin listening for images to appear in the `input` directory. Once an image appears, the image will be processed by `gbc.sh` and then it will be sent to the configured printer as well as the `output` directory.

A [Thermal Printer](https://en.wikipedia.org/wiki/Game_Boy_Printer#Thermal_paper) is strongly recommended.

## Dependencies

### System Dependencies

- [ImageMagick](https://imagemagick.org)
- [Python](https://www.python.org/downloads/)
- [imagesnap](https://github.com/rharder/imagesnap)
- [Node.js](https://nodejs.org/) (for webhook server)

### Node.js Dependencies

- `express` - Web server for webhook endpoint
- `resend` - Resend API client
- `dotenv` - Environment variable management

## Resend Inbound Setup

1. **Create a Resend account** and get your API key
2. **Set up an Inbound domain** in the Resend dashboard
3. **Configure the webhook URL** to point to your server's `/webhook` endpoint
4. **Add your API key** to the `.env` file as `RESEND_API_KEY`

When someone sends an email with image attachments to your Resend inbound address, the webhook will:

1. Receive the webhook event
2. Download all image attachments
3. Save them to the `input` directory
4. The watch script will automatically process and print them

To add:

- Rate limiting
- AI image filering so I don't see things I don't want to see
- Print the email address, subject line, and truncated body (it was choking on this for some reason)
