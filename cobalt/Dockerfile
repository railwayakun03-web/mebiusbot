# Companion Cobalt v11 Service for MEBIUS
# Deploy on Railway as a second service with Root Directory = "cobalt"
# Set env variable:
#   API_URL = https://<your-cobalt-service>.up.railway.app  (or http://cobalt.railway.internal:9000)
# Then in MEBIUS service Variables, set:
#   COBALT_API_URL = http://cobalt.railway.internal:9000   (or the public URL above)
FROM ghcr.io/imputnet/cobalt:11

ENV PORT=9000
EXPOSE 9000
