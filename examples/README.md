# DCR Widgets examples

This folder contains standalone pages that show how to embed the DCR widgets in a website. Each page loads the widget bundles from the jsDelivr CDN.

## Run the examples

You must start the web server in the `examples` folder. Use one of the two procedures that follow.

### Go

1. Go to the `examples` folder:

   ```sh
   cd examples
   ```

2. Start the web server on port 8000:

   ```sh
   go run github.com/eliben/static-server@latest -port 8000
   ```

### Python

1. Go to the `examples` folder:

   ```sh
   cd examples
   ```

2. Start the web server on port 8000:

   ```sh
   python3 -m http.server 8000
   ```

## Why you must use a web server

The widgets send search requests to the dictyBase GraphQL API. If you open a page directly from the disk, the browser uses the `file://` scheme. A `file://` page has the origin `null`. The GraphQL API does not accept requests from the origin `null`, and the browser blocks them (CORS). Thus, the search box shows no results.

A web server gives the page an `http://localhost` origin. The GraphQL API accepts requests from this origin.

The pages also get the widget bundles, the fonts, and the icons from the internet. Thus, you must have an internet connection.

## Browse and test the examples

Open [http://localhost:8000/](http://localhost:8000/) in a browser to see the list of examples. Click an example to open it. To do a test of the search box, type 3 or more characters, for example `sadA`. Then select a result in the list.
