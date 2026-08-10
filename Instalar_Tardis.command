#!/bin/bash
# =======================================================
# INSTALADOR AUTOMÁTICO DE TARDIS ASSISTANT PARA macOS
# =======================================================

echo "🚀 Iniciando instalación de Tardis Assistant..."
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

# 1. Crear entorno virtual de Python autónomo
echo "📦 Configurando entorno virtual en tu Mac..."
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi

# 2. Instalar dependencias necesarias automáticamente
source venv/bin/activate
echo "⚡ Instalando dependencias (FastAPI, PyWebView, Uvicorn)..."
pip install --upgrade pip --quiet
if [ -f "requirements.txt" ]; then
    pip install -r requirements.txt --quiet
else
    pip install fastapi uvicorn requests python-multipart pywebview --quiet
fi

PYTHON_VENV_EXE="$DIR/venv/bin/python3"

# 3. Crear aplicación nativa Tardis Assistant.app en ~/Applications
TARGET_APP_DIR="$HOME/Applications/Tardis Assistant.app"
if [ ! -d "$HOME/Applications" ]; then
    mkdir -p "$HOME/Applications"
fi

rm -rf "$TARGET_APP_DIR"
mkdir -p "$TARGET_APP_DIR/Contents/MacOS"
mkdir -p "$TARGET_APP_DIR/Contents/Resources"

# Copiar icono TARDIS
if [ -f "$DIR/AppIcon.icns" ]; then
    cp "$DIR/AppIcon.icns" "$TARGET_APP_DIR/Contents/Resources/AppIcon.icns"
fi

# Info.plist
cat << EOF > "$TARGET_APP_DIR/Contents/Info.plist"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>launch</string>
    <key>CFBundleIdentifier</key>
    <string>com.tardis.assistant</string>
    <key>CFBundleName</key>
    <string>Tardis Assistant</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>LSMinimumSystemVersion</key>
    <string>10.13</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
EOF

# Script ejecutable interno
cat << EOF > "$TARGET_APP_DIR/Contents/MacOS/launch"
#!/bin/bash
export PATH="$HOME/.local/bin:$DIR/venv/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:\$PATH"
cd "$DIR"
"$PYTHON_VENV_EXE" desktop_app.py 8000
EOF

chmod +x "$TARGET_APP_DIR/Contents/MacOS/launch"

# 4. Crear acceso directo limpio en el Escritorio
DESKTOP_APP_DIR="$HOME/Desktop/Tardis Assistant.app"
rm -rf "$DESKTOP_APP_DIR"
cp -R "$TARGET_APP_DIR" "$DESKTOP_APP_DIR"
touch "$DESKTOP_APP_DIR"
touch "$TARGET_APP_DIR"

echo "--------------------------------------------------------"
echo "✅ ¡Instalación de Tardis Assistant completada con éxito!"
echo "📍 App instalada en: $TARGET_APP_DIR"
echo "📍 Acceso directo en: $DESKTOP_APP_DIR"
echo "--------------------------------------------------------"
osascript -e 'display notification "Tardis Assistant ya está lista en tu carpeta de Aplicaciones y Escritorio." with title "Tardis Assistant"' 2>/dev/null || true
