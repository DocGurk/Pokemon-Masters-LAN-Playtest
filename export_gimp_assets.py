"""Export reusable artwork layers from the original GIMP 3 templates."""

import argparse
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path


TYPES = (
    "Bug", "Dark", "Dragon", "Electric", "Fairy", "Fighting", "Fire", "Flying",
    "Ghost", "Grass", "Ground", "Ice", "Normal", "Poison", "Psychic", "Rock",
    "Steel", "Water",
)
ABILITIES = (
    "Antidote", "Cut", "Dig", "Flash", "Fly", "Healer", "Pickup", "Ride",
    "Strength", "Surf", "Teleport", "Versatile",
)
STAR_LAYERS = {"1-1": "1", **{f"{filled}-{total}": f"{total}-{filled}"
                               for total in (2, 3) for filled in range(1, total + 1)}}
CHIP_TEMPLATE = "Single Pokemon/000_NewTemplate.xcf"


def export_plan(source):
    template = source / "000_NewTemplate.xcf"
    if not template.is_file():
        template = source / CHIP_TEMPLATE
    plan = {
        str(template.resolve()): (
            [(f"type-{kind.lower()}", ["Type Icons & Abilities", "Main Type", kind], False)
             for kind in TYPES]
            + [(f"ability-{name.lower()}", ["Type Icons & Abilities", "Ablilities", "1 Type", "1-1",
                                           f"1-1 {name}"], False) for name in ABILITIES]
            + [(f"stars-{key}", ["Evolution", "Stars", name], False)
               for key, name in STAR_LAYERS.items()]
            + [(f"border-{tier.lower()}", ["Borders", tier], True)
               for tier in ("Pink", "Green", "Blue", "Yellow", "Red")]
        ),
    }
    trap = source / "MISC/S_Trapped_Token.xcf"
    if not trap.is_file():
        trap = Path(__file__).resolve().parent.parent / "GIMP Files/MISC/S_Trapped_Token.xcf"
    if trap.is_file():
        plan[str(trap.resolve())] = [("trap", ["Icon"], False)]
    return plan


def gimp_console():
    for name in ("gimp-console-3.0", "gimp-console-3", "gimp-console"):
        executable = shutil.which(name)
        if executable:
            return executable
    for variable in ("LOCALAPPDATA", "ProgramFiles"):
        if variable not in os.environ:
            continue
        root = Path(os.environ[variable])
        if variable == "LOCALAPPDATA":
            root /= "Programs"
        executable = root / "GIMP 3/bin/gimp-console-3.0.exe"
        if executable.is_file():
            return str(executable)
    raise SystemExit("GIMP 3 console not found. Pass its path with --gimp.")


def export_with_gimp():
    from gi.repository import Gio, Gimp

    job = json.loads(Path(os.environ["POKEMON_GIMP_JOB"]).read_text(encoding="utf-8"))
    output = Path(job["output"])
    png = Gimp.get_pdb().lookup_procedure("file-png-export")
    for source, exports in job["plan"].items():
        original = Gimp.file_load(Gimp.RunMode.NONINTERACTIVE, Gio.File.new_for_path(source))
        for key, names, full_canvas in exports:
            children = original.get_layers()
            for name in names:
                layer = next((child for child in children if child.get_name() == name), None)
                if layer is None:
                    raise ValueError(f"{source}: missing layer {' / '.join(names)}")
                children = layer.get_children() if layer.is_group() else []
            width = original.get_width() if full_canvas else layer.get_width()
            height = original.get_height() if full_canvas else layer.get_height()
            image = Gimp.Image.new(width, height, Gimp.ImageBaseType.RGB)
            copy = Gimp.Layer.new_from_drawable(layer, image)
            image.insert_layer(copy, None, 0)
            copy.set_offsets(0, 0)
            copy.set_visible(True)
            config = png.create_config()
            config.set_property("run-mode", Gimp.RunMode.NONINTERACTIVE)
            config.set_property("image", image)
            config.set_property("file", Gio.File.new_for_path(str(output / f"{key}.png")))
            result = png.run(config)
            if result.index(0) != Gimp.PDBStatusType.SUCCESS:
                raise RuntimeError(f"GIMP could not export {key}")
            image.delete()
        original.delete()


def main():
    from PIL import Image

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", type=Path, default=Path("gimp"),
                        help="Folder containing 000_NewTemplate.xcf or the full GIMP archive.")
    parser.add_argument("--output", type=Path, default=Path("assets/gimp-assets"))
    parser.add_argument("--gimp", help="Path to the GIMP 3 console executable.")
    args = parser.parse_args()
    plan = export_plan(args.source)
    for source in plan:
        if not Path(source).is_file():
            parser.error(f"Missing GIMP source file: {source}")
    with tempfile.TemporaryDirectory(prefix="pokemon-gimp-") as work:
        work = Path(work)
        job = work / "job.json"
        job.write_text(json.dumps({"output": str(work), "plan": plan}), encoding="utf-8")
        env = dict(os.environ, GIMP3_DIRECTORY=str(work / "profile"),
                   POKEMON_GIMP_JOB=str(job), POKEMON_GIMP_WORKER=str(Path(__file__).resolve()))
        command = "import os, runpy; runpy.run_path(os.environ['POKEMON_GIMP_WORKER'], run_name='gimp_worker')"
        result = subprocess.run(
            [args.gimp or gimp_console(), "--new-instance", "--no-interface", "--no-fonts",
             "--batch-interpreter=python-fu-eval", "--batch", command, "--quit"],
            env=env, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180,
        )
        exports = [(key, full_canvas) for group in plan.values() for key, _, full_canvas in group]
        missing = [key for key, _ in exports if not (work / f"{key}.png").is_file()]
        if result.returncode or missing:
            raise SystemExit(f"GIMP export failed. Missing: {', '.join(missing)}\n{result.stderr[-3500:]}")
        for key, full_canvas in exports:
            file = work / f"{key}.png"
            with Image.open(file) as raw:
                art = raw.convert("RGBA")
            bounds = art.getchannel("A").getbbox()
            if bounds is None:
                raise SystemExit(f"GIMP exported an empty layer: {key}")
            if not full_canvas:
                art = art.crop(bounds)
            art.save(file, "PNG")
        args.output.mkdir(parents=True, exist_ok=True)
        for key, _ in exports:
            shutil.copyfile(work / f"{key}.png", args.output / f"{key}.png")
        print(f"Exported {len(exports)} original GIMP layers to {args.output}")


if __name__ == "gimp_worker":
    export_with_gimp()
elif __name__ == "__main__":
    main()
