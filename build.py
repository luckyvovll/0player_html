import argparse
import os
from pathlib import Path
import shutil
import subprocess


def main():
    parser = argparse.ArgumentParser(description="Build 0.5players for WebGL 2.")
    parser.add_argument("--raylib", required=True, type=Path, help="Path to raylib 5.5 source")
    args = parser.parse_args()
    raylib = args.raylib.resolve() / "src"
    emcc = shutil.which("emcc")
    emxx = shutil.which("em++")
    if not emcc or not emxx:
        parser.error("Activate Emscripten SDK before running the build.")
    root = Path(__file__).resolve().parent
    os.chdir(root)

    build = Path(".build")
    dist = Path("dist")
    build.mkdir(exist_ok=True)
    dist.mkdir(exist_ok=True)

    defines = ["-DPLATFORM_WEB", "-DGRAPHICS_API_OPENGL_ES3"]
    modules = ["rcore", "rshapes", "rtextures", "rtext", "rmodels", "raudio", "utils"]
    objects = []
    for module in modules:
        source = raylib / f"{module}.c"
        obj = build / f"{module}.o"
        subprocess.run(
            [emcc, "-c", str(source), "-o", str(obj), "-O3", *defines],
            check=True,
        )
        objects.append(str(obj))

    assets = ["level.bin", "tiles.glb", "walls.png", "wires.png"]
    preload = []
    for asset in assets:
        preload += ["--preload-file", f"assets/{asset}@/assets/{asset}"]
    preload += ["--preload-file", "assets/replays.bin@/replays.bin"]
    subprocess.run(
        [
            emxx, "src/main.cpp", *objects, "-I", str(raylib), *defines,
            "-std=c++20", "-O3", "-DNDEBUG", "-sUSE_GLFW=3",
            "-sMIN_WEBGL_VERSION=2", "-sMAX_WEBGL_VERSION=2",
            "-sALLOW_MEMORY_GROWTH=1", "-sENVIRONMENT=web",
            "-sEXPORTED_RUNTIME_METHODS=HEAPU8",
            *preload, "-o", str(dist / "game.js"),
        ],
        check=True,
    )
    shutil.copytree("site", dist, dirs_exist_ok=True)


if __name__ == "__main__":
    main()
