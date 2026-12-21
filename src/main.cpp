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
std::vector<char> original_level;

#include "progress.cpp"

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
    notify_progress();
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

EMSCRIPTEN_KEEPALIVE int game_can_touch_drag(float x, float y) {
    IVec pos = world.cell_at_screen({x, y});
    if (world.editor.on || pos.x == -1) return false;
    int tile = world.get_cell(pos).tile;
    if (tile == -1) return false;
    if (world.tiles.at(tile).selected) return true;
    return std::none_of(world.tiles.begin(), world.tiles.end(),
                        [](const Tile &item) { return item.selected; });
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
    if (!overview && world.camera.offset.x < world.camera.offset.y)
        target.x -= std::min(5.f, 0.8f * world.camera.offset.x / zoom);
    update_view(zoom / world.camera.offset.y, target);
}

EMSCRIPTEN_KEEPALIVE void game_move(int direction) {
    if (!world.editor.on && direction >= DIR_LEFT && direction <= DIR_DOWN)
        world.buffered_actions.push_back(Action {.type = ACTION_MOVE, .dir = (Direction)direction});
}

EMSCRIPTEN_KEEPALIVE void game_history(int redo) {
    world.history_requests.push_back(redo != 0);
}

EMSCRIPTEN_KEEPALIVE size_t game_progress_size() {
    if (editor_used || world.move.stage != STAGE_NONE)
        return 0;
    size_t current = world.undo_idx - 1;
    size_t first = current - std::min(current, history_limit);
    size_t last = std::min(world.undo.size(), current + history_limit + 1);
    uint32_t count = last - first;
    uint32_t cursor = current - first;
    progress_bytes.clear();
    save_pod(&save_magic, progress_bytes);
    save_pod(&save_version, progress_bytes);
    save_pod(&count, progress_bytes);
    save_pod(&cursor, progress_bytes);
    for (size_t i = first; i < last; ++i) {
        if (i == current)
            world.save(progress_bytes);
        else
            progress_bytes.insert(progress_bytes.end(), world.undo[i].begin(), world.undo[i].end());
    }
    return progress_bytes.size();
}

EMSCRIPTEN_KEEPALIVE const char *game_progress_data() {
    return progress_bytes.data();
}

EMSCRIPTEN_KEEPALIVE char *game_receive_progress(size_t length) {
    if (length < save_header || length > maximum_save_size())
        return nullptr;
    received_progress.resize(length);
    return received_progress.data();
}

EMSCRIPTEN_KEEPALIVE bool game_restore_progress() {
    if (received_progress.size() < save_header)
        return false;
    const char *data = received_progress.data();
    uint32_t count = progress_field<uint32_t>(data + 8);
    uint32_t cursor = progress_field<uint32_t>(data + 12);
    size_t snapshot_size = original_level.size();
    if (progress_field<uint32_t>(data) != save_magic ||
        progress_field<uint32_t>(data + 4) != save_version ||
        count > 2 * history_limit + 1 || cursor >= count ||
        received_progress.size() != save_header + count * snapshot_size)
        return false;
    const char *snapshots = data + save_header;
    std::vector<std::vector<char>> history;
    for (size_t i = 0; i < count; ++i) {
        const char *snapshot = snapshots + i * snapshot_size;
        if (!valid_snapshot(snapshot))
            return false;
        history.emplace_back(snapshot, snapshot + snapshot_size);
    }

    world.load(history[cursor], false);
    world.undo = std::move(history);
    world.undo_idx = cursor + 1;
    clear_transient_progress();
    float half_height = world.camera.offset.y;
    float zoom = std::clamp(world.absolute_zoom * half_height, overview_zoom(), 96.f);
    update_view(zoom / half_height, world.camera.target);
    ++world.progress_revision;
    observe_progress();
    return true;
}

EMSCRIPTEN_KEEPALIVE void game_restart() {
    world.load(original_level, false);
    clear_transient_progress();
    game_view(0);
    world.undo.clear();
    world.undo_idx = 0;
    world.push_undo();
}
}

int main() {
    int width = EM_ASM_INT({ return Module.canvas.parentElement.clientWidth; });
    int height = EM_ASM_INT({ return Module.canvas.parentElement.clientHeight; });
    // CSS sizes the board. Disable raylib's automatic resize to the whole window.
    InitWindow(std::max(1, width), std::max(1, height), "0.5players");
    if (!IsWindowReady() || !read_whole_file("assets/level.bin", original_level)) {
        EM_ASM({ Module.onGameError(); });
        return 1;
    }

    world.load(original_level, false);
    world.load_replays_from_file();
    starting_position = world.camera.target;
    world.init_finish();
    sync_viewport();
    game_view(0);
    observe_progress();
    if (!render_init(world)) {
        EM_ASM({ Module.onGameError(); });
        return 1;
    }
    EM_ASM({ Module.onGameReady(); });
    emscripten_set_main_loop(frame, 0, true);
}
