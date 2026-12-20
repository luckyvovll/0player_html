#include "raylib.h"
#include "raymath.h"
#include <emscripten.h>
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <cstring>
#include <deque>
#include <fstream>
#include <iostream>
#include <sstream>
#include <unordered_set>
#include <vector>

#include "common.cpp"
#include "serialization.cpp"
#include "power.cpp"
#include "update.cpp"
#include "render.cpp"

namespace {
World world;
Vector2 starting_position;

float overview_zoom() {
    Vector2 visible = world.camera.offset / world.size.to_float();
    return 0.94f * std::min(visible.x, visible.y);
}

void update_view(float absolute_zoom, Vector2 target) {
    world.absolute_zoom = absolute_zoom;
    world.camera.zoom = absolute_zoom * world.camera.offset.y;
    world.camera.target = Vector2Clamp(target, {0, 0}, world.size.to_float());
}

void sync_viewport() {
    world.camera.offset = {GetRenderWidth() / 2.f, GetRenderHeight() / 2.f};
    world.camera.zoom = world.absolute_zoom * world.camera.offset.y;
}

void frame() {
    BeginDrawing();
    update(world);
    render(world);
    EndDrawing();
}
}

extern "C" {
EMSCRIPTEN_KEEPALIVE void game_resize(int width, int height) {
    float old_zoom = world.camera.zoom;
    bool was_overview = std::abs(world.absolute_zoom - overview_zoom() / world.camera.offset.y) < 1e-5f;
    SetWindowSize(width, height);
    sync_viewport();
    float pixels_per_cell = was_overview ? overview_zoom() : std::max(overview_zoom(), old_zoom);
    update_view(pixels_per_cell / world.camera.offset.y, world.camera.target);
}

EMSCRIPTEN_KEEPALIVE int game_has_tile(float x, float y) {
    IVec pos = world.cell_at_screen({x, y});
    return pos.x != -1 && world.get_cell(pos).tile != -1;
}

EMSCRIPTEN_KEEPALIVE void game_select(float x, float y) {
    IVec pos = world.cell_at_screen({x, y});
    if (!world.editor.on && pos.x != -1)
        world.buffered_actions.push_back(Action {.type = ACTION_SELECT, .pos = pos});
}

EMSCRIPTEN_KEEPALIVE void game_drag(float x, float y) {
    IVec pos = world.cell_at_screen({x, y});
    if (!world.editor.on && pos.x != -1)
        buffer_drag(world, pos);
}

EMSCRIPTEN_KEEPALIVE void game_cancel_drag() {
    if (!world.buffered_actions.empty() && world.buffered_actions.back().type == ACTION_DRAG)
        world.buffered_actions.pop_back();
}

EMSCRIPTEN_KEEPALIVE void game_gesture(float old_x, float old_y, float x, float y, float scale) {
    Vector2 anchor = GetScreenToWorld2D({old_x, old_y}, world.camera);
    float zoom = std::clamp(world.camera.zoom * scale, overview_zoom(), 96.f);
    Vector2 target = anchor - (Vector2{x, y} - world.camera.offset) / zoom;
    update_view(zoom / world.camera.offset.y, target);
}

EMSCRIPTEN_KEEPALIVE void game_view(int overview) {
    float zoom = overview ? overview_zoom() : std::clamp(world.camera.offset.x / 6.f, 18.f, 38.f);
    Vector2 target = overview ? world.size.to_float() * .5f : starting_position;
    update_view(zoom / world.camera.offset.y, target);
}

EMSCRIPTEN_KEEPALIVE void game_move(int direction) {
    if (!world.editor.on && direction >= DIR_LEFT && direction <= DIR_DOWN)
        world.buffered_actions.push_back(Action {.type = ACTION_MOVE, .dir = (Direction)direction});
}

EMSCRIPTEN_KEEPALIVE void game_history(int redo) {
    world.history_requests.push_back(redo != 0);
}
}

int main() {
    int width = EM_ASM_INT({ return Module.canvas.parentElement.clientWidth; });
    int height = EM_ASM_INT({ return Module.canvas.parentElement.clientHeight; });
    // CSS sizes the board. Disable raylib's automatic resize to the whole window.
    InitWindow(std::max(1, width), std::max(1, height), "0.5players");
    if (!IsWindowReady() || !world.load_from_file("assets/level.bin", false)) {
        EM_ASM({ Module.onGameError(); });
        return 1;
    }

    world.load_replays_from_file();
    starting_position = world.camera.target;
    world.init_finish();
    sync_viewport();
    game_view(0);
    if (!render_init(world)) {
        EM_ASM({ Module.onGameError(); });
        return 1;
    }
    EM_ASM({ Module.onGameReady(); });
    emscripten_set_main_loop(frame, 0, true);
}
