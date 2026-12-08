// Run through Illustrator's DoJavaScriptFile. args[0] is the project directory.
(function(root, first, count) {
    var folder = new Folder(root + "/assets/v3/avatars/illustrator");
    var evidence = new Folder(root + "/artifact/v3-roster");
    var sheets = folder.getFiles("*.svg");
    sheets.sort(function(a,b) {return a.name < b.name ? -1 : 1;});
    var results = [], savedInteraction = app.userInteractionLevel;
    function write(file, lines) {
        file.encoding = "UTF-8";
        if (!file.open("w")) throw Error("Cannot write " + file.fsName);
        file.write(lines.join("\n") + "\n"); file.close();
    }
    var end = Math.min(sheets.length, first + count);
    if(first > 0){
        var audit = new File(evidence.fsName+"/illustrator-reopen.tsv");
        audit.encoding="UTF-8";
        if(!audit.open("r"))throw Error("Missing preceding export checks");
        var rows=audit.read().split(/\r?\n/);audit.close();
        for(var row=0;row<first;row++){
            var expected=decodeURI(sheets[row].name).replace(/\.svg$/i,".ai");
            if(!rows[row+1] || rows[row+1].split("\t")[0]!==expected)throw Error("Missing verified export: "+expected);
            results.push(rows[row+1]);
        }
    }
    function nameOf(item) { return String(item.name).replace(/_/g," ").replace(/ +/g," ").replace(/^ | $/g,""); }
    function children(group) {
        var list=[];
        for(var j=0;j<group.pageItems.length;j++) if(group.pageItems[j].parent===group)list.push(group.pageItems[j]);
        return list;
    }
    var captions={};
    function fullName(n){return captions[n]?n+" | "+captions[n]:n;}
    function topGroupNames(markup){
        var tags=/<\/?g\b[^>]*>/g,depth=0,names=[],match;
        while((match=tags.exec(markup))!==null){
            var tag=match[0];
            if(tag.charAt(1)==="/"){depth--;continue;}
            if(depth===0){var id=/\bid="([^"]+)"/.exec(tag)[1].replace(/_/g," "), caption=/aria-label="([^"]+)"/.exec(tag);names.push(id);if(caption)captions[id]=caption[1];}
            if(tag.charAt(tag.length-2)!=="/")depth++;
        }
        if(depth!==0 || !names.length)throw Error("Invalid SVG group structure");
        return names;
    }
    function promote(doc,item,name,visible) {
        var ly=doc.layers.add(); ly.name=name; item.hidden=false;
        var before=item.geometricBounds;
        item.move(ly,ElementPlacement.PLACEATBEGINNING);
        var after=item.geometricBounds;
        for(var i=0;i<4;i++)if(Math.abs(before[i]-after[i])>.02)throw Error("Registration changed: "+name);
        ly.visible=visible;
    }
    function split(doc,item,name) {
        item.hidden=false;
        var parts=children(item);
        if(parts.length===1 && parts[0].typename==="GroupItem" && !parts[0].name)parts=children(parts[0]);
        for(var j=parts.length-1;j>=0;j--){
            var part=parts[j], partName=nameOf(part).replace(name+" ","");
            if(part.typename!=="GroupItem" || !partName)throw Error("Unnamed animation group in "+name);
            promote(doc,part,name+" / "+partName,true);
        }
        item.remove();
    }
    app.userInteractionLevel=UserInteractionLevel.DONTDISPLAYALERTS;
    try {
        for(var i=first;i<end;i++){
            var source=sheets[i], output=new File(source.fsName.replace(/\.svg$/i,".ai")), doc=null;
            try{
                if(!source.open("r"))throw Error("Cannot read "+source.fsName);
                var sourceGroups;
                source.encoding="UTF-8"; captions={};
                try{sourceGroups=topGroupNames(source.read());}finally{source.close();}
                doc=app.open(source);
                var initial=doc.layers[0], groups=children(initial);
                if(groups.length!==sourceGroups.length)throw Error("SVG groups lost during import: "+source.name);
                for(var j=groups.length-1;j>=0;j--){
                    var item=groups[j], n=nameOf(item);
                    if(n==="wear training" || n==="face neutral")split(doc,item,n);
                    else promote(doc,item,fullName(n),n==="hairBack" || n==="hairFront");
                }
                if(initial.pageItems.length===0)initial.remove();
                var opts=new IllustratorSaveOptions();
                opts.pdfCompatible=true; opts.compressed=true;
                doc.saveAs(output,opts); doc.close(SaveOptions.DONOTSAVECHANGES); doc=null;
                doc=app.open(output);
                var required=["hairBack","hairFront","face neutral / eyeL","face neutral / eyeR","face neutral / browL",
                    "face neutral / mouth","face neutral / nose","wear training / forearmR","wear training / handR",
                    "wear theater","wear mv other","face tired","switch blink","switch wave hand","lip a","lip mbp","guides pivots",
                    "nod back","nod face","nod front","wear training / sleeveLowerL","wear training / sleeveLowerR",
                    "wear training / trouserSeat","wear training / bodice","wear concert music",
                    "accessory theater","accessory concert music","wear theater popstar","wear theater mt opening","wear mv sukiish room","accessory mv sukiish room","wear theater mt","wear mv sukiish",
                    "accessory theater popstar","accessory theater mt","accessory mv sukiish"];
                for(var q=0;q<required.length;q++)doc.layers.getByName(required[q]);
                for(var g=0;g<sourceGroups.length;g++){
                    var originalName=sourceGroups[g];
                    if(originalName!=="wear training" && originalName!=="face neutral")doc.layers.getByName(fullName(originalName));
                }
                if(doc.placedItems.length || doc.rasterItems.length || doc.pathItems.length<200)throw Error("Editable paths missing");
                if(doc.layers.getByName("switch blink").visible || !doc.layers.getByName("face neutral / mouth").visible)throw Error("Layer visibility mismatch");
                results.push([decodeURI(output.name),doc.layers.length,doc.pathItems.length,doc.rasterItems.length,doc.placedItems.length].join("\t"));
                if(i===0){
                    var png=new ExportOptionsPNG24(); png.transparency=true; png.artBoardClipping=true;
                    doc.exportFile(new File(evidence.fsName+"/saho-illustrator-reopen"),ExportType.PNG24,png);
                    for(var k=0;k<doc.layers.length;k++){
                        var activeLayer=doc.layers[k];
                        if(activeLayer.name.indexOf("wear training /")===0 || /^face neutral \/ (eye|brow)/.test(activeLayer.name))activeLayer.visible=false;
                    }
                    doc.layers.getByName("wear theater").visible=true;
                    doc.layers.getByName("switch blink").visible=true;
                    doc.layers.getByName("accessory theater").visible=true;
                    doc.exportFile(new File(evidence.fsName+"/saho-illustrator-switch"),ExportType.PNG24,png);
                    var unit="u74 wimbledon 1", costume=doc.layers.getByName(fullName("wear "+unit)), hat=doc.layers.getByName(fullName("accessory "+unit));
                    doc.layers.getByName("wear theater").visible=false;
                    doc.layers.getByName("accessory theater").visible=false;
                    doc.layers.getByName("switch blink").visible=false;
                    for(var l=0;l<doc.layers.length;l++)if(/^face neutral \/ (eye|brow)/.test(doc.layers[l].name))doc.layers[l].visible=true;
                    costume.visible=true;hat.visible=true;
                    doc.exportFile(new File(evidence.fsName+"/unit-wardrobe/Illustrator-wimbledon-on"),ExportType.PNG24,png);
                    hat.visible=false;
                    doc.exportFile(new File(evidence.fsName+"/unit-wardrobe/Illustrator-wimbledon-off"),ExportType.PNG24,png);
                }
            } finally { if(doc)doc.close(SaveOptions.DONOTSAVECHANGES); }
            write(new File(evidence.fsName+"/illustrator-reopen.tsv"),["file\tlayers\tpaths\traster\tlinked"].concat(results));
        }
        write(new File(evidence.fsName+"/illustrator-reopen.tsv"),["file\tlayers\tpaths\traster\tlinked"].concat(results));
        return results.length+" Illustrator documents saved and reopened";
    } finally { app.userInteractionLevel=savedInteraction; }
})(arguments[0],Number(arguments[1] || 0),Number(arguments[2] || 9999));
