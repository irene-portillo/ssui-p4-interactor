# Interactor

## Set up 

1. Go to Google AI Studio (https://aistudio.google.com/api-keys) and create
an API key. COPY YOUR API KEY, DON'T LOSE IT 

2. Make an .env file at root and add 
```
GEMINI_API_KEY="YOUR-API-KEY-FROM-GOOGLE-AI-STUDIO" 
```
in its own line, then restart server. 

3. Install project dependencies via
```
npm install 
npm install @google/genai
```

Then you should be all set! 

## Running program 

1. In a terminal run 
```
node backend/server.js
```

2. Then just view via http://localhost:8080

NOTE: I tested with receipts in extras/receipts/...

## How to edit (if would like to fork and build on later)
1. Open terminal and run for auto compilation of ts to js files 
```
tsc -w
```

2. Then in another terminal run 
```
node backend/server.js
```

3. Continue to code as normal!

## Architecture 
I used ChatGPT.com to create this architecture diagram for easier viewing and 
understanding. 

![Alt text description](./extras/diagrams/receipt-architecture.png)

## Design

### NOTSE
Used project 2 as toolkit base 
- clipping implimentation
- springs/struts
- resizable square via dragging corner
- base objs etc 

Also used canva for design 
- made paper texture by collaging a few of the same img together  
- made falling receipts background by also ordering/collaging imgs together 
- drew receipt design from canva imgs 

Also used ChatGPT.com to keep iterating on prompt and keep making more specific 
until errors were reduced

## Implemented interactions

- drag and drop items to assign or share
- reorder items and move whole receipt columns
- ctrl click to toggle selection
- shift drag to select multiple items
- drag multiple selected items together
- snapping and preview before dropping
- tilting effect when dragging items
- autoscroll near edges while dragging or selecting
- double click to edit names and item properties
- rectangle selection with move and resize
- freehand lasso selection
- undo/redo
- resize board and adjust spacing between items
- checkboxes, dropdown, btn interactions

### Drew inspiration for interactors from the following platforms 

Wix.com 
- tilting movement for items 
- snapping 
- editing text via double clicking 
- reordering items by just dragging them to place 

Pinterest 
- cropping feature 

MS paint 
- cropping feature 
- freehand lasso 

Lectures topics   
- preview of adding item / removing items (feedforward/feedback)
- grabbable and resizable objs (affordances)
- showing an action screen at a time and simplifying UI (attention) 
- making encouraged action btn black (Minimize saturated colors)
- dragging items directly to people (direct manipulation)
- undo/redo (large topic before midterm but impl here)
- size of title and action btns (hierarchy)

Papaspizzeria.io
- glow and linking glow on objs
