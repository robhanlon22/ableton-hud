# HUD behavior

The HUD reads clip timing from Live. Its controls affect the display and
window only. Automated tests use a fake Live server.

## Display

The monospaced counter shows `Bar:Beat:16th`. Full view includes the
transport status and the clip, track and scene names. Use their Live colors
when available, neutral styling otherwise, and a dash for each missing name.

| State        | Expected display                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| Playing      | The counter advances or counts down. The playback indicator shows **Playing**.                                 |
| Stopped      | The **Stopped** indicator appears. The counter holds its position until playback resumes.                      |
| Disconnected | Show **Disconnected** in full view. Reset the counter to `0:0:0` and clear the previous clip, track and scene. |

In full view, the counter changes color during the last bar of the clip or
loop. A beat flashes for 150 ms, a downbeat or last-bar beat for 230 ms,
and a last-bar downbeat for 320 ms. Entering the last bar between beats
changes the color without extending the flash.

Keep the digits readable during flashes. Dim the counter when disconnected
and keep the window and controls visible even when transport data is missing.

## Controls and persistence

- **Elapsed / Remaining** changes the label and counter direction.
- **Pin** keeps the HUD above other windows by default. After a toggle,
  the icon reflects the window's actual always-on-top setting.
- **Track lock** keeps the current track selected in the HUD until unlocked.
  The padlock shows whether the HUD follows the selection in Live.
- **Compact view** hides the metadata and footer and resizes the window to
  the counter. Playback updates during a resize must preserve the requested
  layout. **Show full HUD** restores the expanded size and position.

On relaunch, restore the timing mode, track lock, always-on-top setting,
compact view and window bounds. Closing in compact view must preserve the
expanded window bounds for the next time the user shows the full HUD.
