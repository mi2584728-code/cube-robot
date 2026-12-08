# Cube Robot - a 3D robot in raw WebGL

A robot built out of blocks and drawn with hand-written WebGL, with no 3D library and no build step.
Each joint moves on its own, and a Walk button animates the legs.

Live demo: https://cube-robot.onrender.com

## Controls

- Head: left / right
- Right arm and left arm: up / down
- Right elbow and left elbow: bend / straighten
- Right leg and left leg: forward / back
- Walk / Stop
- Reset

## Run it locally

Open `index.html` in any WebGL-capable browser (Chrome, Edge, Firefox). Nothing to install.

## Files

- `index.html` - the canvas and the control buttons
- `script.js` - the WebGL setup, the shaders and the joint matrices
- `style.css` - the page styling

## Stack

WebGL, JavaScript, HTML and CSS.
