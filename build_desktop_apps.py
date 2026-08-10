import os
import sys
import stat
import shutil

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DESKTOP_DIR = os.path.expanduser("~/Desktop")
PROJECTS = [
    ("Tardis Assistant", BASE_DIR, 8000)
]

def make_executable(file_path):
    st = os.stat(file_path)
    os.chmod(file_path, st.st_mode | stat.S_IEXEC | stat.S_IXGRP | stat.S_IXOTH)

def create_mac_app(app_title, project_dir, port):
    app_name = f"{app_title}.app"
    desktop_app_path = os.path.join(DESKTOP_DIR, app_name)
    local_app_path = os.path.join(project_dir, app_name)
    python_exe = sys.executable

    for app_path in [desktop_app_path, local_app_path]:
        if os.path.exists(app_path):
            shutil.rmtree(app_path)

        contents_dir = os.path.join(app_path, "Contents")
        macos_dir = os.path.join(contents_dir, "MacOS")
        resources_dir = os.path.join(contents_dir, "Resources")
        os.makedirs(macos_dir, exist_ok=True)
        os.makedirs(resources_dir, exist_ok=True)

        icns_src = os.path.join(project_dir, "AppIcon.icns")
        icon_plist_entry = ""
        if os.path.exists(icns_src):
            shutil.copy(icns_src, os.path.join(resources_dir, "AppIcon.icns"))
            icon_plist_entry = "    <key>CFBundleIconFile</key>\n    <string>AppIcon</string>\n"

        plist_content = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>launch</string>
    <key>CFBundleIdentifier</key>
    <string>com.tardis.assistant</string>
    <key>CFBundleName</key>
    <string>{app_title}</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0</string>
{icon_plist_entry}    <key>LSMinimumSystemVersion</key>
    <string>10.13</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
"""
        with open(os.path.join(contents_dir, "Info.plist"), "w", encoding="utf-8") as f:
            f.write(plist_content)

        launcher_path = os.path.join(macos_dir, "launch")
        launcher_script = f"""#!/bin/bash
export PATH="$HOME/.local/bin:$PATH:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "{project_dir}"
"{python_exe}" desktop_app.py {port}
"""
        with open(launcher_path, "w", encoding="utf-8") as f:
            f.write(launcher_script)
        make_executable(launcher_path)

        command_file = os.path.join(project_dir, f"Iniciar {app_title}.command")
        with open(command_file, "w", encoding="utf-8") as f:
            f.write(launcher_script)
        make_executable(command_file)

    print(f"Created native macOS App: {app_name} on Desktop and in {project_dir}")

def main():
    for title, path, port in PROJECTS:
        create_mac_app(title, path, port)

if __name__ == "__main__":
    main()
