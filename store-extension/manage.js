(() => {
  // work/importer/node_modules/read-excel-file/modules/xml/xmlBrowser.js
  var xmlBrowser_default = {
    createDocument: function createDocument(content) {
      return new DOMParser().parseFromString(content.trim(), "text/xml");
    }
  };

  // work/importer/node_modules/fflate/esm/browser.js
  var u8 = Uint8Array;
  var u16 = Uint16Array;
  var u32 = Uint32Array;
  var fleb = new u8([
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    1,
    1,
    1,
    2,
    2,
    2,
    2,
    3,
    3,
    3,
    3,
    4,
    4,
    4,
    4,
    5,
    5,
    5,
    5,
    0,
    /* unused */
    0,
    0,
    /* impossible */
    0
  ]);
  var fdeb = new u8([
    0,
    0,
    0,
    0,
    1,
    1,
    2,
    2,
    3,
    3,
    4,
    4,
    5,
    5,
    6,
    6,
    7,
    7,
    8,
    8,
    9,
    9,
    10,
    10,
    11,
    11,
    12,
    12,
    13,
    13,
    /* unused */
    0,
    0
  ]);
  var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
  var freb = function(eb, start) {
    var b = new u16(31);
    for (var i = 0; i < 31; ++i) {
      b[i] = start += 1 << eb[i - 1];
    }
    var r = new u32(b[30]);
    for (var i = 1; i < 30; ++i) {
      for (var j = b[i]; j < b[i + 1]; ++j) {
        r[j] = j - b[i] << 5 | i;
      }
    }
    return [b, r];
  };
  var _a = freb(fleb, 2);
  var fl = _a[0];
  var revfl = _a[1];
  fl[28] = 258, revfl[258] = 28;
  var _b = freb(fdeb, 0);
  var fd = _b[0];
  var revfd = _b[1];
  var rev = new u16(32768);
  for (i = 0; i < 32768; ++i) {
    x = (i & 43690) >>> 1 | (i & 21845) << 1;
    x = (x & 52428) >>> 2 | (x & 13107) << 2;
    x = (x & 61680) >>> 4 | (x & 3855) << 4;
    rev[i] = ((x & 65280) >>> 8 | (x & 255) << 8) >>> 1;
  }
  var x;
  var i;
  var hMap = (function(cd, mb, r) {
    var s = cd.length;
    var i = 0;
    var l = new u16(mb);
    for (; i < s; ++i) {
      if (cd[i])
        ++l[cd[i] - 1];
    }
    var le = new u16(mb);
    for (i = 0; i < mb; ++i) {
      le[i] = le[i - 1] + l[i - 1] << 1;
    }
    var co;
    if (r) {
      co = new u16(1 << mb);
      var rvb = 15 - mb;
      for (i = 0; i < s; ++i) {
        if (cd[i]) {
          var sv = i << 4 | cd[i];
          var r_1 = mb - cd[i];
          var v = le[cd[i] - 1]++ << r_1;
          for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
            co[rev[v] >>> rvb] = sv;
          }
        }
      }
    } else {
      co = new u16(s);
      for (i = 0; i < s; ++i) {
        if (cd[i]) {
          co[i] = rev[le[cd[i] - 1]++] >>> 15 - cd[i];
        }
      }
    }
    return co;
  });
  var flt = new u8(288);
  for (i = 0; i < 144; ++i)
    flt[i] = 8;
  var i;
  for (i = 144; i < 256; ++i)
    flt[i] = 9;
  var i;
  for (i = 256; i < 280; ++i)
    flt[i] = 7;
  var i;
  for (i = 280; i < 288; ++i)
    flt[i] = 8;
  var i;
  var fdt = new u8(32);
  for (i = 0; i < 32; ++i)
    fdt[i] = 5;
  var i;
  var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
  var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
  var max = function(a) {
    var m = a[0];
    for (var i = 1; i < a.length; ++i) {
      if (a[i] > m)
        m = a[i];
    }
    return m;
  };
  var bits = function(d, p, m) {
    var o = p / 8 | 0;
    return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
  };
  var bits16 = function(d, p) {
    var o = p / 8 | 0;
    return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
  };
  var shft = function(p) {
    return (p + 7) / 8 | 0;
  };
  var slc = function(v, s, e) {
    if (s == null || s < 0)
      s = 0;
    if (e == null || e > v.length)
      e = v.length;
    var n = new (v.BYTES_PER_ELEMENT == 2 ? u16 : v.BYTES_PER_ELEMENT == 4 ? u32 : u8)(e - s);
    n.set(v.subarray(s, e));
    return n;
  };
  var ec = [
    "unexpected EOF",
    "invalid block type",
    "invalid length/literal",
    "invalid distance",
    "stream finished",
    "no stream handler",
    ,
    "no callback",
    "invalid UTF-8 data",
    "extra field too long",
    "date not in range 1980-2099",
    "filename too long",
    "stream finishing",
    "invalid zip data"
    // determined by unknown compression method
  ];
  var err = function(ind, msg, nt) {
    var e = new Error(msg || ec[ind]);
    e.code = ind;
    if (Error.captureStackTrace)
      Error.captureStackTrace(e, err);
    if (!nt)
      throw e;
    return e;
  };
  var inflt = function(dat, buf, st) {
    var sl = dat.length;
    if (!sl || st && st.f && !st.l)
      return buf || new u8(0);
    var noBuf = !buf || st;
    var noSt = !st || st.i;
    if (!st)
      st = {};
    if (!buf)
      buf = new u8(sl * 3);
    var cbuf = function(l2) {
      var bl = buf.length;
      if (l2 > bl) {
        var nbuf = new u8(Math.max(bl * 2, l2));
        nbuf.set(buf);
        buf = nbuf;
      }
    };
    var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
    var tbts = sl * 8;
    do {
      if (!lm) {
        final = bits(dat, pos, 1);
        var type = bits(dat, pos + 1, 3);
        pos += 3;
        if (!type) {
          var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
          if (t > sl) {
            if (noSt)
              err(0);
            break;
          }
          if (noBuf)
            cbuf(bt + l);
          buf.set(dat.subarray(s, t), bt);
          st.b = bt += l, st.p = pos = t * 8, st.f = final;
          continue;
        } else if (type == 1)
          lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
        else if (type == 2) {
          var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
          var tl = hLit + bits(dat, pos + 5, 31) + 1;
          pos += 14;
          var ldt = new u8(tl);
          var clt = new u8(19);
          for (var i = 0; i < hcLen; ++i) {
            clt[clim[i]] = bits(dat, pos + i * 3, 7);
          }
          pos += hcLen * 3;
          var clb = max(clt), clbmsk = (1 << clb) - 1;
          var clm = hMap(clt, clb, 1);
          for (var i = 0; i < tl; ) {
            var r = clm[bits(dat, pos, clbmsk)];
            pos += r & 15;
            var s = r >>> 4;
            if (s < 16) {
              ldt[i++] = s;
            } else {
              var c = 0, n = 0;
              if (s == 16)
                n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
              else if (s == 17)
                n = 3 + bits(dat, pos, 7), pos += 3;
              else if (s == 18)
                n = 11 + bits(dat, pos, 127), pos += 7;
              while (n--)
                ldt[i++] = c;
            }
          }
          var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
          lbt = max(lt);
          dbt = max(dt);
          lm = hMap(lt, lbt, 1);
          dm = hMap(dt, dbt, 1);
        } else
          err(1);
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
      }
      if (noBuf)
        cbuf(bt + 131072);
      var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
      var lpos = pos;
      for (; ; lpos = pos) {
        var c = lm[bits16(dat, pos) & lms], sym = c >>> 4;
        pos += c & 15;
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (!c)
          err(2);
        if (sym < 256)
          buf[bt++] = sym;
        else if (sym == 256) {
          lpos = pos, lm = null;
          break;
        } else {
          var add = sym - 254;
          if (sym > 264) {
            var i = sym - 257, b = fleb[i];
            add = bits(dat, pos, (1 << b) - 1) + fl[i];
            pos += b;
          }
          var d = dm[bits16(dat, pos) & dms], dsym = d >>> 4;
          if (!d)
            err(3);
          pos += d & 15;
          var dt = fd[dsym];
          if (dsym > 3) {
            var b = fdeb[dsym];
            dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
          }
          if (pos > tbts) {
            if (noSt)
              err(0);
            break;
          }
          if (noBuf)
            cbuf(bt + 131072);
          var end = bt + add;
          for (; bt < end; bt += 4) {
            buf[bt] = buf[bt - dt];
            buf[bt + 1] = buf[bt + 1 - dt];
            buf[bt + 2] = buf[bt + 2 - dt];
            buf[bt + 3] = buf[bt + 3 - dt];
          }
          bt = end;
        }
      }
      st.l = lm, st.p = lpos, st.b = bt, st.f = final;
      if (lm)
        final = 1, st.m = lbt, st.d = dm, st.n = dbt;
    } while (!final);
    return bt == buf.length ? buf : slc(buf, 0, bt);
  };
  var et = /* @__PURE__ */ new u8(0);
  var b2 = function(d, b) {
    return d[b] | d[b + 1] << 8;
  };
  var b4 = function(d, b) {
    return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
  };
  var b8 = function(d, b) {
    return b4(d, b) + b4(d, b + 4) * 4294967296;
  };
  function inflateSync(data, out) {
    return inflt(data, out);
  }
  var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
  var tds = 0;
  try {
    td.decode(et, { stream: true });
    tds = 1;
  } catch (e) {
  }
  var dutf8 = function(d) {
    for (var r = "", i = 0; ; ) {
      var c = d[i++];
      var eb = (c > 127) + (c > 223) + (c > 239);
      if (i + eb > d.length)
        return [r, slc(d, i - 1)];
      if (!eb)
        r += String.fromCharCode(c);
      else if (eb == 3) {
        c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
      } else if (eb & 1)
        r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
      else
        r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
    }
  };
  function strFromU8(dat, latin1) {
    if (latin1) {
      var r = "";
      for (var i = 0; i < dat.length; i += 16384)
        r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
      return r;
    } else if (td)
      return td.decode(dat);
    else {
      var _a2 = dutf8(dat), out = _a2[0], ext = _a2[1];
      if (ext.length)
        err(8);
      return out;
    }
  }
  var slzh = function(d, b) {
    return b + 30 + b2(d, b + 26) + b2(d, b + 28);
  };
  var zh = function(d, b, z) {
    var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl, bs = b4(d, b + 20);
    var _a2 = z && bs == 4294967295 ? z64e(d, es, efl) : [bs, b4(d, b + 24), b4(d, b + 42)], sc = _a2[0], su = _a2[1], off = _a2[2];
    return [b2(d, b + 10), sc, su, fn, es + efl + b2(d, b + 32), off];
  };
  var z64e = function(d, b, l) {
    var e = b + l;
    for (; b2(d, b) != 1; b += 4 + b2(d, b + 2)) {
      if (b + 4 > e)
        err(13);
    }
    return [b8(d, b + 12), b8(d, b + 4), b8(d, b + 20)];
  };
  function unzipSync(data, opts) {
    var files = {};
    var e = data.length - 22;
    for (; b4(data, e) != 101010256; --e) {
      if (!e || data.length - e > 65558)
        err(13);
    }
    ;
    var c = b2(data, e + 8);
    if (!c)
      return {};
    var o = b4(data, e + 16);
    var z = o == 4294967295 || c == 65535;
    if (z) {
      var ze = b4(data, e - 12);
      z = b4(data, ze) == 101075792;
      if (z) {
        c = b4(data, ze + 32);
        o = b4(data, ze + 48);
      }
    }
    var fltr = opts && opts.filter;
    for (var i = 0; i < c; ++i) {
      var _a2 = zh(data, o, z), c_2 = _a2[0], sc = _a2[1], su = _a2[2], fn = _a2[3], no = _a2[4], off = _a2[5], b = slzh(data, off);
      o = no;
      if (!fltr || fltr({
        name: fn,
        size: sc,
        originalSize: su,
        compression: c_2
      })) {
        if (!c_2)
          files[fn] = slc(data, b, b + sc);
        else if (c_2 == 8)
          files[fn] = inflateSync(data.subarray(b, b + sc), new u8(su));
        else
          err(14, "unknown compression type " + c_2);
      }
    }
    return files;
  }

  // work/importer/node_modules/read-excel-file/modules/read/unpackXlsxFileBrowser.js
  function unpackXlsxFile(input) {
    if (input instanceof File) {
      return input.arrayBuffer().then(unpackXlsxArrayBuffer);
    }
    if (input instanceof Blob) {
      return input.arrayBuffer().then(unpackXlsxArrayBuffer);
    }
    return unpackXlsxArrayBuffer(input);
  }
  function unpackXlsxArrayBuffer(arrayBuffer) {
    var archive = new Uint8Array(arrayBuffer);
    var contents = unzipSync(archive);
    return Promise.resolve(getContents(contents));
  }
  function getContents(contents) {
    var unzippedFiles = [];
    for (var _i = 0, _Object$keys = Object.keys(contents); _i < _Object$keys.length; _i++) {
      var key = _Object$keys[_i];
      unzippedFiles[key] = strFromU8(contents[key]);
    }
    return unzippedFiles;
  }

  // work/importer/node_modules/read-excel-file/modules/xml/dom.js
  function findChild(node, tagName) {
    var i = 0;
    while (i < node.childNodes.length) {
      var childNode = node.childNodes[i];
      if (childNode.nodeType === 1 && getTagName(childNode) === tagName) {
        return childNode;
      }
      i++;
    }
  }
  function findChildren(node, tagName) {
    var results = [];
    var i = 0;
    while (i < node.childNodes.length) {
      var childNode = node.childNodes[i];
      if (childNode.nodeType === 1 && getTagName(childNode) === tagName) {
        results.push(childNode);
      }
      i++;
    }
    return results;
  }
  function forEach(node, tagName, func) {
    var i = 0;
    while (i < node.childNodes.length) {
      var childNode = node.childNodes[i];
      if (tagName) {
        if (childNode.nodeType === 1 && getTagName(childNode) === tagName) {
          func(childNode, i);
        }
      } else {
        func(childNode, i);
      }
      i++;
    }
  }
  function map(node, tagName, func) {
    var results = [];
    forEach(node, tagName, function(node2, i) {
      results.push(func(node2, i));
    });
    return results;
  }
  var NAMESPACE_REG_EXP = /.+\:/;
  function getTagName(element) {
    return element.tagName.replace(NAMESPACE_REG_EXP, "");
  }
  function getOuterXml(node) {
    if (node.nodeType !== 1) {
      return node.textContent;
    }
    var xml = "<" + getTagName(node);
    var j = 0;
    while (j < node.attributes.length) {
      xml += " " + node.attributes[j].name + '="' + node.attributes[j].value + '"';
      j++;
    }
    xml += ">";
    var i = 0;
    while (i < node.childNodes.length) {
      xml += getOuterXml(node.childNodes[i]);
      i++;
    }
    xml += "</" + getTagName(node) + ">";
    return xml;
  }

  // work/importer/node_modules/read-excel-file/modules/xml/xlsx.js
  function getCells(document2) {
    var worksheet = document2.documentElement;
    var sheetData = findChild(worksheet, "sheetData");
    var cells = [];
    forEach(sheetData, "row", function(row) {
      forEach(row, "c", function(cell) {
        cells.push(cell);
      });
    });
    return cells;
  }
  function getCellValue(document2, node) {
    return findChild(node, "v");
  }
  function getCellInlineStringValue(document2, node) {
    if (node.firstChild && getTagName(node.firstChild) === "is" && node.firstChild.firstChild && getTagName(node.firstChild.firstChild) === "t") {
      return node.firstChild.firstChild.textContent;
    }
  }
  function getDimensions(document2) {
    var worksheet = document2.documentElement;
    var dimensions = findChild(worksheet, "dimension");
    if (dimensions) {
      return dimensions.getAttribute("ref");
    }
  }
  function getBaseStyles(document2) {
    var styleSheet = document2.documentElement;
    var cellStyleXfs = findChild(styleSheet, "cellStyleXfs");
    if (cellStyleXfs) {
      return findChildren(cellStyleXfs, "xf");
    }
    return [];
  }
  function getCellStyles(document2) {
    var styleSheet = document2.documentElement;
    var cellXfs = findChild(styleSheet, "cellXfs");
    if (!cellXfs) {
      return [];
    }
    return findChildren(cellXfs, "xf");
  }
  function getNumberFormats(document2) {
    var styleSheet = document2.documentElement;
    var numberFormats = [];
    var numFmts = findChild(styleSheet, "numFmts");
    if (numFmts) {
      return findChildren(numFmts, "numFmt");
    }
    return [];
  }
  function getSharedStrings(document2) {
    var sst = document2.documentElement;
    return map(sst, "si", function(string) {
      var t = findChild(string, "t");
      if (t) {
        return t.textContent;
      }
      var value = "";
      forEach(string, "r", function(r) {
        value += findChild(r, "t").textContent;
      });
      return value;
    });
  }
  function getWorkbookProperties(document2) {
    var workbook = document2.documentElement;
    return findChild(workbook, "workbookPr");
  }
  function getRelationships(document2) {
    var relationships = document2.documentElement;
    return findChildren(relationships, "Relationship");
  }
  function getSheets(document2) {
    var workbook = document2.documentElement;
    var sheets = findChild(workbook, "sheets");
    return findChildren(sheets, "sheet");
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseProperties.js
  function parseProperties(content, xml) {
    var book = xml.createDocument(content);
    var properties = {};
    var workbookProperties = getWorkbookProperties(book);
    if (workbookProperties && workbookProperties.getAttribute("date1904") === "1") {
      properties.epoch1904 = true;
    }
    properties.sheets = [];
    var addSheetInfo = function addSheetInfo2(sheet) {
      if (sheet.getAttribute("name")) {
        properties.sheets.push({
          id: sheet.getAttribute("sheetId"),
          name: sheet.getAttribute("name"),
          relationId: sheet.getAttribute("r:id")
        });
      }
    };
    getSheets(book).forEach(addSheetInfo);
    return properties;
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseFilePaths.js
  function parseFilePaths(content, xml) {
    var document2 = xml.createDocument(content);
    var filePaths = {
      sheets: {},
      sharedStrings: void 0,
      styles: void 0
    };
    var addFilePathInfo = function addFilePathInfo2(relationship) {
      var filePath = relationship.getAttribute("Target");
      var fileType = relationship.getAttribute("Type");
      switch (fileType) {
        case "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles":
          filePaths.styles = getFilePath(filePath);
          break;
        case "http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings":
          filePaths.sharedStrings = getFilePath(filePath);
          break;
        case "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet":
          filePaths.sheets[relationship.getAttribute("Id")] = getFilePath(filePath);
          break;
      }
    };
    getRelationships(document2).forEach(addFilePathInfo);
    return filePaths;
  }
  function getFilePath(path) {
    if (path[0] === "/") {
      return path.slice("/".length);
    }
    return "xl/" + path;
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseStyles.js
  function _typeof(o) {
    "@babel/helpers - typeof";
    return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof(o);
  }
  function ownKeys(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function(r2) {
        return Object.getOwnPropertyDescriptor(e, r2).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys(Object(t), true).forEach(function(r2) {
        _defineProperty(e, r2, t[r2]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function(r2) {
        Object.defineProperty(e, r2, Object.getOwnPropertyDescriptor(t, r2));
      });
    }
    return e;
  }
  function _defineProperty(obj, key, value) {
    key = _toPropertyKey(key);
    if (key in obj) {
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
    } else {
      obj[key] = value;
    }
    return obj;
  }
  function _toPropertyKey(arg) {
    var key = _toPrimitive(arg, "string");
    return _typeof(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive(input, hint) {
    if (_typeof(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function parseStyles(content, xml) {
    if (!content) {
      return {};
    }
    var doc = xml.createDocument(content);
    var baseStyles = getBaseStyles(doc).map(parseCellStyle);
    var numberFormats = getNumberFormats(doc).map(parseNumberFormatStyle).reduce(function(formats, format) {
      formats[format.id] = format;
      return formats;
    }, []);
    var getCellStyle = function getCellStyle2(xf) {
      if (xf.hasAttribute("xfId")) {
        return _objectSpread(_objectSpread({}, baseStyles[xf.xfId]), parseCellStyle(xf, numberFormats));
      }
      return parseCellStyle(xf, numberFormats);
    };
    return getCellStyles(doc).map(getCellStyle);
  }
  function parseNumberFormatStyle(numFmt) {
    return {
      id: numFmt.getAttribute("numFmtId"),
      template: numFmt.getAttribute("formatCode")
    };
  }
  function parseCellStyle(xf, numFmts) {
    var style = {};
    if (xf.hasAttribute("numFmtId")) {
      var numberFormatId = xf.getAttribute("numFmtId");
      if (numFmts[numberFormatId]) {
        style.numberFormat = numFmts[numberFormatId];
      } else {
        style.numberFormat = {
          id: numberFormatId
        };
      }
    }
    return style;
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseSharedStrings.js
  function parseSharedStrings(content, xml) {
    if (!content) {
      return [];
    }
    return getSharedStrings(xml.createDocument(content));
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseDate.js
  function parseExcelDate(excelSerialDate, options) {
    if (options && options.epoch1904) {
      excelSerialDate += 1462;
    }
    var daysBeforeUnixEpoch = 70 * 365 + 19;
    var hour = 60 * 60 * 1e3;
    return new Date(Math.round((excelSerialDate - daysBeforeUnixEpoch) * 24 * hour));
  }

  // work/importer/node_modules/read-excel-file/modules/read/isDateTimestamp.js
  function _createForOfIteratorHelperLoose(o, allowArrayLike) {
    var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"];
    if (it) return (it = it.call(o)).next.bind(it);
    if (Array.isArray(o) || (it = _unsupportedIterableToArray(o)) || allowArrayLike && o && typeof o.length === "number") {
      if (it) o = it;
      var i = 0;
      return function() {
        if (i >= o.length) return { done: true };
        return { done: false, value: o[i++] };
      };
    }
    throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen);
  }
  function _arrayLikeToArray(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function isDateTimestamp(styleId, styles, options) {
    if (styleId) {
      var style = styles[styleId];
      if (!style) {
        throw new Error("Cell style not found: ".concat(styleId));
      }
      if (!style.numberFormat) {
        return false;
      }
      if (
        // Whether it's a "number format" that's conventionally used for storing date timestamps.
        BUILT_IN_DATE_NUMBER_FORMAT_IDS.indexOf(Number(style.numberFormat.id)) >= 0 || // Whether it's a "number format" that uses a "formatting template"
        // that the developer is certain is a date formatting template.
        options.dateFormat && style.numberFormat.template === options.dateFormat || // Whether the "smart formatting template" feature is not disabled
        // and it has detected that it's a date formatting template by looking at it.
        options.smartDateParser !== false && style.numberFormat.template && isDateTemplate(style.numberFormat.template)
      ) {
        return true;
      }
    }
  }
  var BUILT_IN_DATE_NUMBER_FORMAT_IDS = [14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57];
  var DATE_FORMAT_WEIRD_PREFIX = /^\[\$-414\]/;
  var DATE_FORMAT_WEIRD_POSTFIX = /;@$/;
  function isDateTemplate(template) {
    template = template.toLowerCase();
    template = template.replace(DATE_FORMAT_WEIRD_PREFIX, "");
    template = template.replace(DATE_FORMAT_WEIRD_POSTFIX, "");
    var tokens = template.split(/\W+/);
    for (var _iterator = _createForOfIteratorHelperLoose(tokens), _step; !(_step = _iterator()).done; ) {
      var token = _step.value;
      if (DATE_TEMPLATE_TOKENS.indexOf(token) < 0) {
        return false;
      }
    }
    return true;
  }
  var DATE_TEMPLATE_TOKENS = [
    // Seconds (min two digits). Example: "05".
    "ss",
    // Minutes (min two digits). Example: "05". Could also be "Months". Weird.
    "mm",
    // Hours. Example: "1".
    "h",
    // Hours (min two digits). Example: "01".
    "hh",
    // "AM" part of "AM/PM". Lowercased just in case.
    "am",
    // "PM" part of "AM/PM". Lowercased just in case.
    "pm",
    // Day. Example: "1"
    "d",
    // Day (min two digits). Example: "01"
    "dd",
    // Month (numeric). Example: "1".
    "m",
    // Month (numeric, min two digits). Example: "01". Could also be "Minutes". Weird.
    "mm",
    // Month (shortened month name). Example: "Jan".
    "mmm",
    // Month (full month name). Example: "January".
    "mmmm",
    // Two-digit year. Example: "20".
    "yy",
    // Full year. Example: "2020".
    "yyyy",
    // I don't have any idea what "e" means.
    // It's used in "built-in" XLSX formats:
    // * 27 '[$-404]e/m/d';
    // * 36 '[$-404]e/m/d';
    // * 50 '[$-404]e/m/d';
    // * 57 '[$-404]e/m/d';
    "e"
  ];

  // work/importer/node_modules/read-excel-file/modules/read/parseCellValue.js
  function parseCellValue(value, type, _ref) {
    var getInlineStringValue = _ref.getInlineStringValue, getInlineStringXml = _ref.getInlineStringXml, getStyleId = _ref.getStyleId, styles = _ref.styles, values = _ref.values, properties = _ref.properties, options = _ref.options;
    if (!type) {
      type = "n";
    }
    switch (type) {
      // XLSX tends to store all strings as "shared" (indexed) ones
      // using "s" cell type (for saving on strage space).
      // "str" cell type is then generally only used for storing
      // formula-pre-calculated cell values.
      case "str":
        value = parseString(value, options);
        break;
      // Sometimes, XLSX stores strings as "inline" strings rather than "shared" (indexed) ones.
      // Perhaps the specification doesn't force it to use one or another.
      // Example: `<sheetData><row r="1"><c r="A1" s="1" t="inlineStr"><is><t>Test 123</t></is></c></row></sheetData>`.
      case "inlineStr":
        value = getInlineStringValue();
        if (value === void 0) {
          throw new Error('Unsupported "inline string" cell value structure: '.concat(getInlineStringXml()));
        }
        value = parseString(value, options);
        break;
      // XLSX tends to store string values as "shared" (indexed) ones.
      // "Shared" strings is a way for an Excel editor to reduce
      // the file size by storing "commonly used" strings in a dictionary
      // and then referring to such strings by their index in that dictionary.
      // Example: `<sheetData><row r="1"><c r="A1" s="1" t="s"><v>0</v></c></row></sheetData>`.
      case "s":
        var sharedStringIndex = Number(value);
        if (isNaN(sharedStringIndex)) {
          throw new Error('Invalid "shared" string index: '.concat(value));
        }
        if (sharedStringIndex >= values.length) {
          throw new Error('An out-of-bounds "shared" string index: '.concat(value));
        }
        value = values[sharedStringIndex];
        value = parseString(value, options);
        break;
      // Boolean (TRUE/FALSE) values are stored as either "1" or "0"
      // in cells of type "b".
      case "b":
        if (value === "1") {
          value = true;
        } else if (value === "0") {
          value = false;
        } else {
          throw new Error('Unsupported "boolean" cell value: '.concat(value));
        }
        break;
      // XLSX specification seems to support cells of type "z":
      // blank "stub" cells that should be ignored by data processing utilities.
      case "z":
        value = void 0;
        break;
      // XLSX specification also defines cells of type "e" containing a numeric "error" code.
      // It's not clear what that means though.
      // They also wrote: "and `w` property stores its common name".
      // It's unclear what they meant by that.
      case "e":
        value = decodeError(value);
        break;
      // XLSX supports date cells of type "d", though seems like it (almost?) never
      // uses it for storing dates, preferring "n" numeric timestamp cells instead.
      // The value of a "d" cell is supposedly a string in "ISO 8601" format.
      // I haven't seen an XLSX file having such cells.
      // Example: `<sheetData><row r="1"><c r="A1" s="1" t="d"><v>2021-06-10T00:47:45.700Z</v></c></row></sheetData>`.
      case "d":
        if (value === void 0) {
          break;
        }
        var parsedDate = new Date(value);
        if (isNaN(parsedDate.valueOf())) {
          throw new Error('Unsupported "date" cell value: '.concat(value));
        }
        value = parsedDate;
        break;
      // Numeric cells have type "n".
      case "n":
        if (value === void 0) {
          break;
        }
        var isDateTimestampNumber = isDateTimestamp(getStyleId(), styles, options);
        if (isDateTimestampNumber) {
          value = parseNumberDefault(value);
          value = parseExcelDate(value, properties);
        } else {
          value = (options.parseNumber || parseNumberDefault)(value);
        }
        break;
      default:
        throw new TypeError("Cell type not supported: ".concat(type));
    }
    if (value === void 0) {
      value = null;
    }
    return value;
  }
  function decodeError(errorCode) {
    switch (errorCode) {
      case 0:
        return "#NULL!";
      case 7:
        return "#DIV/0!";
      case 15:
        return "#VALUE!";
      case 23:
        return "#REF!";
      case 29:
        return "#NAME?";
      case 36:
        return "#NUM!";
      case 42:
        return "#N/A";
      case 43:
        return "#GETTING_DATA";
      default:
        return "#ERROR_".concat(errorCode);
    }
  }
  function parseString(value, options) {
    if (options.trim !== false) {
      value = value.trim();
    }
    if (value === "") {
      value = void 0;
    }
    return value;
  }
  function parseNumberDefault(stringifiedNumber) {
    var parsedNumber = Number(stringifiedNumber);
    if (isNaN(parsedNumber)) {
      throw new Error('Invalid "numeric" cell value: '.concat(stringifiedNumber));
    }
    return parsedNumber;
  }

  // work/importer/node_modules/read-excel-file/modules/read/coordinates.js
  var LETTERS = ["", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"];
  function calculateDimensions(cells) {
    var comparator = function comparator2(a, b) {
      return a - b;
    };
    var allRows = cells.map(function(cell) {
      return cell.row;
    }).sort(comparator);
    var allCols = cells.map(function(cell) {
      return cell.column;
    }).sort(comparator);
    var minRow = allRows[0];
    var maxRow = allRows[allRows.length - 1];
    var minCol = allCols[0];
    var maxCol = allCols[allCols.length - 1];
    return [{
      row: minRow,
      column: minCol
    }, {
      row: maxRow,
      column: maxCol
    }];
  }
  function columnLettersToNumber(columnLetters) {
    var n = 0;
    var i = 0;
    while (i < columnLetters.length) {
      n *= 26;
      n += LETTERS.indexOf(columnLetters[i]);
      i++;
    }
    return n;
  }
  function parseCellCoordinates(coords) {
    coords = coords.split(/(\d+)/);
    return [
      // Row.
      parseInt(coords[1]),
      // Column.
      columnLettersToNumber(coords[0].trim())
    ];
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseCell.js
  function parseCell(node, sheet, xml, values, styles, properties, options) {
    var coords = parseCellCoordinates(node.getAttribute("r"));
    var valueElement = getCellValue(sheet, node);
    var value = valueElement && valueElement.textContent;
    var type;
    if (node.hasAttribute("t")) {
      type = node.getAttribute("t");
    }
    return {
      row: coords[0],
      column: coords[1],
      value: parseCellValue(value, type, {
        getInlineStringValue: function getInlineStringValue() {
          return getCellInlineStringValue(sheet, node);
        },
        getInlineStringXml: function getInlineStringXml() {
          return getOuterXml(node);
        },
        getStyleId: function getStyleId() {
          return node.getAttribute("s");
        },
        styles,
        values,
        properties,
        options
      })
    };
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseCells.js
  function parseCells(sheet, xml, values, styles, properties, options) {
    var cells = getCells(sheet);
    if (cells.length === 0) {
      return [];
    }
    return cells.map(function(node) {
      return parseCell(node, sheet, xml, values, styles, properties, options);
    });
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseDimensions.js
  function _slicedToArray(arr, i) {
    return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _unsupportedIterableToArray2(arr, i) || _nonIterableRest();
  }
  function _nonIterableRest() {
    throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray2(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray2(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray2(o, minLen);
  }
  function _arrayLikeToArray2(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function _iterableToArrayLimit(r, l) {
    var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (null != t) {
      var e, n, i, u, a = [], f = true, o = false;
      try {
        if (i = (t = t.call(r)).next, 0 === l) {
          if (Object(t) !== t) return;
          f = false;
        } else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l); f = true) ;
      } catch (r2) {
        o = true, n = r2;
      } finally {
        try {
          if (!f && null != t["return"] && (u = t["return"](), Object(u) !== u)) return;
        } finally {
          if (o) throw n;
        }
      }
      return a;
    }
  }
  function _arrayWithHoles(arr) {
    if (Array.isArray(arr)) return arr;
  }
  function parseDimensions(sheet) {
    var dimensions = getDimensions(sheet);
    if (dimensions) {
      dimensions = dimensions.split(":").map(parseCellCoordinates).map(function(_ref) {
        var _ref2 = _slicedToArray(_ref, 2), row = _ref2[0], column = _ref2[1];
        return {
          row,
          column
        };
      });
      if (dimensions.length === 1) {
        dimensions = [dimensions[0], dimensions[0]];
      }
      return dimensions;
    }
  }

  // work/importer/node_modules/read-excel-file/modules/read/parseSheet.js
  function parseSheet(content, xml, values, styles, properties, options) {
    var sheet = xml.createDocument(content);
    var cells = parseCells(sheet, xml, values, styles, properties, options);
    var dimensions = parseDimensions(sheet) || calculateDimensions(cells);
    return {
      cells,
      dimensions
    };
  }

  // work/importer/node_modules/read-excel-file/modules/read/dropEmptyRows.js
  function _createForOfIteratorHelperLoose2(o, allowArrayLike) {
    var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"];
    if (it) return (it = it.call(o)).next.bind(it);
    if (Array.isArray(o) || (it = _unsupportedIterableToArray3(o)) || allowArrayLike && o && typeof o.length === "number") {
      if (it) o = it;
      var i = 0;
      return function() {
        if (i >= o.length) return { done: true };
        return { done: false, value: o[i++] };
      };
    }
    throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray3(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray3(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray3(o, minLen);
  }
  function _arrayLikeToArray3(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function dropEmptyRows(data) {
    var _ref = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {}, rowIndexMap = _ref.rowIndexMap, _ref$accessor = _ref.accessor, accessor = _ref$accessor === void 0 ? function(_) {
      return _;
    } : _ref$accessor, onlyTrimAtTheEnd = _ref.onlyTrimAtTheEnd;
    var i = data.length - 1;
    while (i >= 0) {
      var empty = true;
      for (var _iterator = _createForOfIteratorHelperLoose2(data[i]), _step; !(_step = _iterator()).done; ) {
        var cell = _step.value;
        if (accessor(cell) !== null) {
          empty = false;
          break;
        }
      }
      if (empty) {
        data.splice(i, 1);
        if (rowIndexMap) {
          rowIndexMap.splice(i, 1);
        }
      } else if (onlyTrimAtTheEnd) {
        break;
      }
      i--;
    }
    return data;
  }

  // work/importer/node_modules/read-excel-file/modules/read/dropEmptyColumns.js
  function _createForOfIteratorHelperLoose3(o, allowArrayLike) {
    var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"];
    if (it) return (it = it.call(o)).next.bind(it);
    if (Array.isArray(o) || (it = _unsupportedIterableToArray4(o)) || allowArrayLike && o && typeof o.length === "number") {
      if (it) o = it;
      var i = 0;
      return function() {
        if (i >= o.length) return { done: true };
        return { done: false, value: o[i++] };
      };
    }
    throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray4(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray4(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray4(o, minLen);
  }
  function _arrayLikeToArray4(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function dropEmptyColumns(data) {
    var _ref = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {}, _ref$accessor = _ref.accessor, accessor = _ref$accessor === void 0 ? function(_) {
      return _;
    } : _ref$accessor, onlyTrimAtTheEnd = _ref.onlyTrimAtTheEnd;
    var i = data[0].length - 1;
    while (i >= 0) {
      var empty = true;
      for (var _iterator = _createForOfIteratorHelperLoose3(data), _step; !(_step = _iterator()).done; ) {
        var row = _step.value;
        if (accessor(row[i]) !== null) {
          empty = false;
          break;
        }
      }
      if (empty) {
        var j = 0;
        while (j < data.length) {
          data[j].splice(i, 1);
          j++;
        }
      } else if (onlyTrimAtTheEnd) {
        break;
      }
      i--;
    }
    return data;
  }

  // work/importer/node_modules/read-excel-file/modules/read/getData.js
  function _createForOfIteratorHelperLoose4(o, allowArrayLike) {
    var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"];
    if (it) return (it = it.call(o)).next.bind(it);
    if (Array.isArray(o) || (it = _unsupportedIterableToArray5(o)) || allowArrayLike && o && typeof o.length === "number") {
      if (it) o = it;
      var i = 0;
      return function() {
        if (i >= o.length) return { done: true };
        return { done: false, value: o[i++] };
      };
    }
    throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _slicedToArray2(arr, i) {
    return _arrayWithHoles2(arr) || _iterableToArrayLimit2(arr, i) || _unsupportedIterableToArray5(arr, i) || _nonIterableRest2();
  }
  function _nonIterableRest2() {
    throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray5(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray5(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray5(o, minLen);
  }
  function _arrayLikeToArray5(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function _iterableToArrayLimit2(r, l) {
    var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (null != t) {
      var e, n, i, u, a = [], f = true, o = false;
      try {
        if (i = (t = t.call(r)).next, 0 === l) {
          if (Object(t) !== t) return;
          f = false;
        } else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l); f = true) ;
      } catch (r2) {
        o = true, n = r2;
      } finally {
        try {
          if (!f && null != t["return"] && (u = t["return"](), Object(u) !== u)) return;
        } finally {
          if (o) throw n;
        }
      }
      return a;
    }
  }
  function _arrayWithHoles2(arr) {
    if (Array.isArray(arr)) return arr;
  }
  function getData(sheet, options) {
    var dimensions = sheet.dimensions, cells = sheet.cells;
    if (cells.length === 0) {
      return [];
    }
    var _dimensions = _slicedToArray2(dimensions, 2), leftTop = _dimensions[0], rightBottom = _dimensions[1];
    var colsCount = rightBottom.column;
    var rowsCount = rightBottom.row;
    var data = new Array(rowsCount);
    var i = 0;
    while (i < rowsCount) {
      data[i] = new Array(colsCount);
      var j = 0;
      while (j < colsCount) {
        data[i][j] = null;
        j++;
      }
      i++;
    }
    for (var _iterator = _createForOfIteratorHelperLoose4(cells), _step; !(_step = _iterator()).done; ) {
      var cell = _step.value;
      var rowIndex = cell.row - 1;
      var columnIndex = cell.column - 1;
      if (columnIndex < colsCount && rowIndex < rowsCount) {
        data[rowIndex][columnIndex] = cell.value;
      }
    }
    var rowIndexMap = options.rowMap;
    if (rowIndexMap) {
      var _i = 0;
      while (_i < data.length) {
        rowIndexMap[_i] = _i;
        _i++;
      }
    }
    data = dropEmptyRows(dropEmptyColumns(data, {
      onlyTrimAtTheEnd: true
    }), {
      onlyTrimAtTheEnd: true,
      rowIndexMap
    });
    if (options.transformData) {
      data = options.transformData(data);
    }
    return data;
  }

  // work/importer/node_modules/read-excel-file/modules/read/readXlsx.js
  function _typeof2(o) {
    "@babel/helpers - typeof";
    return _typeof2 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof2(o);
  }
  function _createForOfIteratorHelperLoose5(o, allowArrayLike) {
    var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"];
    if (it) return (it = it.call(o)).next.bind(it);
    if (Array.isArray(o) || (it = _unsupportedIterableToArray6(o)) || allowArrayLike && o && typeof o.length === "number") {
      if (it) o = it;
      var i = 0;
      return function() {
        if (i >= o.length) return { done: true };
        return { done: false, value: o[i++] };
      };
    }
    throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray6(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray6(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray6(o, minLen);
  }
  function _arrayLikeToArray6(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function ownKeys2(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function(r2) {
        return Object.getOwnPropertyDescriptor(e, r2).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread2(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys2(Object(t), true).forEach(function(r2) {
        _defineProperty2(e, r2, t[r2]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys2(Object(t)).forEach(function(r2) {
        Object.defineProperty(e, r2, Object.getOwnPropertyDescriptor(t, r2));
      });
    }
    return e;
  }
  function _defineProperty2(obj, key, value) {
    key = _toPropertyKey2(key);
    if (key in obj) {
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
    } else {
      obj[key] = value;
    }
    return obj;
  }
  function _toPropertyKey2(arg) {
    var key = _toPrimitive2(arg, "string");
    return _typeof2(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive2(input, hint) {
    if (_typeof2(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof2(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function readXlsx(contents, xml) {
    var options = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : {};
    if (!options.sheet) {
      options = _objectSpread2({
        sheet: 1
      }, options);
    }
    var getXmlFileContent = function getXmlFileContent2(filePath) {
      if (!contents[filePath]) {
        throw new Error('"'.concat(filePath, '" file not found inside the *.xlsx file zip archive'));
      }
      return contents[filePath];
    };
    var filePaths = parseFilePaths(getXmlFileContent("xl/_rels/workbook.xml.rels"), xml);
    var values = filePaths.sharedStrings ? parseSharedStrings(getXmlFileContent(filePaths.sharedStrings), xml) : [];
    var styles = filePaths.styles ? parseStyles(getXmlFileContent(filePaths.styles), xml) : {};
    var properties = parseProperties(getXmlFileContent("xl/workbook.xml"), xml);
    if (options.getSheets) {
      return properties.sheets.map(function(_ref) {
        var name = _ref.name;
        return {
          name
        };
      });
    }
    var sheetId = getSheetId(options.sheet, properties.sheets);
    if (!sheetId || !filePaths.sheets[sheetId]) {
      throw createSheetNotFoundError(options.sheet, properties.sheets);
    }
    var sheet = parseSheet(getXmlFileContent(filePaths.sheets[sheetId]), xml, values, styles, properties, options);
    options = _objectSpread2({
      // Create a `rowIndexMap` for the original dataset, if not passed,
      // because "empty" rows will be dropped from the input data.
      rowMap: []
    }, options);
    var data = getData(sheet, options);
    if (options.properties) {
      return {
        data,
        properties
      };
    }
    return data;
  }
  function getSheetId(sheet, sheets) {
    if (typeof sheet === "number") {
      var _sheet = sheets[sheet - 1];
      return _sheet && _sheet.relationId;
    }
    for (var _iterator = _createForOfIteratorHelperLoose5(sheets), _step; !(_step = _iterator()).done; ) {
      var _sheet2 = _step.value;
      if (_sheet2.name === sheet) {
        return _sheet2.relationId;
      }
    }
  }
  function createSheetNotFoundError(sheet, sheets) {
    var sheetsList = sheets && sheets.map(function(sheet2, i) {
      return '"'.concat(sheet2.name, '" (#').concat(i + 1, ")");
    }).join(", ");
    return new Error("Sheet ".concat(typeof sheet === "number" ? "#" + sheet : '"' + sheet + '"', " not found in the *.xlsx file.").concat(sheets ? " Available sheets: " + sheetsList + "." : ""));
  }

  // work/importer/node_modules/read-excel-file/modules/types/InvalidError.js
  function _typeof3(o) {
    "@babel/helpers - typeof";
    return _typeof3 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof3(o);
  }
  function _defineProperties(target, props) {
    for (var i = 0; i < props.length; i++) {
      var descriptor = props[i];
      descriptor.enumerable = descriptor.enumerable || false;
      descriptor.configurable = true;
      if ("value" in descriptor) descriptor.writable = true;
      Object.defineProperty(target, _toPropertyKey3(descriptor.key), descriptor);
    }
  }
  function _createClass(Constructor, protoProps, staticProps) {
    if (protoProps) _defineProperties(Constructor.prototype, protoProps);
    if (staticProps) _defineProperties(Constructor, staticProps);
    Object.defineProperty(Constructor, "prototype", { writable: false });
    return Constructor;
  }
  function _toPropertyKey3(arg) {
    var key = _toPrimitive3(arg, "string");
    return _typeof3(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive3(input, hint) {
    if (_typeof3(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof3(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function _classCallCheck(instance, Constructor) {
    if (!(instance instanceof Constructor)) {
      throw new TypeError("Cannot call a class as a function");
    }
  }
  function _inherits(subClass, superClass) {
    if (typeof superClass !== "function" && superClass !== null) {
      throw new TypeError("Super expression must either be null or a function");
    }
    subClass.prototype = Object.create(superClass && superClass.prototype, { constructor: { value: subClass, writable: true, configurable: true } });
    Object.defineProperty(subClass, "prototype", { writable: false });
    if (superClass) _setPrototypeOf(subClass, superClass);
  }
  function _createSuper(Derived) {
    var hasNativeReflectConstruct = _isNativeReflectConstruct();
    return function _createSuperInternal() {
      var Super = _getPrototypeOf(Derived), result;
      if (hasNativeReflectConstruct) {
        var NewTarget = _getPrototypeOf(this).constructor;
        result = Reflect.construct(Super, arguments, NewTarget);
      } else {
        result = Super.apply(this, arguments);
      }
      return _possibleConstructorReturn(this, result);
    };
  }
  function _possibleConstructorReturn(self, call) {
    if (call && (_typeof3(call) === "object" || typeof call === "function")) {
      return call;
    } else if (call !== void 0) {
      throw new TypeError("Derived constructors may only return object or undefined");
    }
    return _assertThisInitialized(self);
  }
  function _assertThisInitialized(self) {
    if (self === void 0) {
      throw new ReferenceError("this hasn't been initialised - super() hasn't been called");
    }
    return self;
  }
  function _wrapNativeSuper(Class) {
    var _cache = typeof Map === "function" ? /* @__PURE__ */ new Map() : void 0;
    _wrapNativeSuper = function _wrapNativeSuper2(Class2) {
      if (Class2 === null || !_isNativeFunction(Class2)) return Class2;
      if (typeof Class2 !== "function") {
        throw new TypeError("Super expression must either be null or a function");
      }
      if (typeof _cache !== "undefined") {
        if (_cache.has(Class2)) return _cache.get(Class2);
        _cache.set(Class2, Wrapper);
      }
      function Wrapper() {
        return _construct(Class2, arguments, _getPrototypeOf(this).constructor);
      }
      Wrapper.prototype = Object.create(Class2.prototype, { constructor: { value: Wrapper, enumerable: false, writable: true, configurable: true } });
      return _setPrototypeOf(Wrapper, Class2);
    };
    return _wrapNativeSuper(Class);
  }
  function _construct(Parent, args, Class) {
    if (_isNativeReflectConstruct()) {
      _construct = Reflect.construct.bind();
    } else {
      _construct = function _construct2(Parent2, args2, Class2) {
        var a = [null];
        a.push.apply(a, args2);
        var Constructor = Function.bind.apply(Parent2, a);
        var instance = new Constructor();
        if (Class2) _setPrototypeOf(instance, Class2.prototype);
        return instance;
      };
    }
    return _construct.apply(null, arguments);
  }
  function _isNativeReflectConstruct() {
    if (typeof Reflect === "undefined" || !Reflect.construct) return false;
    if (Reflect.construct.sham) return false;
    if (typeof Proxy === "function") return true;
    try {
      Boolean.prototype.valueOf.call(Reflect.construct(Boolean, [], function() {
      }));
      return true;
    } catch (e) {
      return false;
    }
  }
  function _isNativeFunction(fn) {
    return Function.toString.call(fn).indexOf("[native code]") !== -1;
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf2(o2, p2) {
      o2.__proto__ = p2;
      return o2;
    };
    return _setPrototypeOf(o, p);
  }
  function _getPrototypeOf(o) {
    _getPrototypeOf = Object.setPrototypeOf ? Object.getPrototypeOf.bind() : function _getPrototypeOf2(o2) {
      return o2.__proto__ || Object.getPrototypeOf(o2);
    };
    return _getPrototypeOf(o);
  }
  var InvalidError = /* @__PURE__ */ (function(_Error) {
    _inherits(InvalidError2, _Error);
    var _super = _createSuper(InvalidError2);
    function InvalidError2(reason) {
      var _this;
      _classCallCheck(this, InvalidError2);
      _this = _super.call(this, "invalid");
      _this.reason = reason;
      return _this;
    }
    return _createClass(InvalidError2);
  })(/* @__PURE__ */ _wrapNativeSuper(Error));

  // work/importer/node_modules/read-excel-file/modules/types/Number.js
  function NumberType(value) {
    if (typeof value === "string") {
      var stringifiedValue = value;
      value = Number(value);
      if (String(value) !== stringifiedValue) {
        throw new InvalidError("not_a_number");
      }
    }
    if (typeof value !== "number") {
      throw new InvalidError("not_a_number");
    }
    if (isNaN(value)) {
      throw new InvalidError("invalid_number");
    }
    if (!isFinite(value)) {
      throw new InvalidError("out_of_bounds");
    }
    return value;
  }

  // work/importer/node_modules/read-excel-file/modules/types/String.js
  function StringType(value) {
    if (typeof value === "string") {
      return value;
    }
    if (typeof value === "number") {
      if (isNaN(value)) {
        throw new InvalidError("invalid_number");
      }
      if (!isFinite(value)) {
        throw new InvalidError("out_of_bounds");
      }
      return String(value);
    }
    throw new InvalidError("not_a_string");
  }

  // work/importer/node_modules/read-excel-file/modules/types/Boolean.js
  function BooleanType(value) {
    if (typeof value === "boolean") {
      return value;
    }
    throw new InvalidError("not_a_boolean");
  }

  // work/importer/node_modules/read-excel-file/modules/types/Date.js
  function DateType(value, _ref) {
    var properties = _ref.properties;
    if (value instanceof Date) {
      if (isNaN(value.valueOf())) {
        throw new InvalidError("out_of_bounds");
      }
      return value;
    }
    if (typeof value === "number") {
      if (isNaN(value)) {
        throw new InvalidError("invalid_number");
      }
      if (!isFinite(value)) {
        throw new InvalidError("out_of_bounds");
      }
      var date = parseExcelDate(value, properties);
      if (isNaN(date.valueOf())) {
        throw new InvalidError("out_of_bounds");
      }
      return date;
    }
    throw new InvalidError("not_a_date");
  }

  // work/importer/node_modules/read-excel-file/modules/read/schema/mapToObjects.js
  function _slicedToArray3(arr, i) {
    return _arrayWithHoles3(arr) || _iterableToArrayLimit3(arr, i) || _unsupportedIterableToArray7(arr, i) || _nonIterableRest3();
  }
  function _nonIterableRest3() {
    throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _iterableToArrayLimit3(r, l) {
    var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"];
    if (null != t) {
      var e, n, i, u, a = [], f = true, o = false;
      try {
        if (i = (t = t.call(r)).next, 0 === l) {
          if (Object(t) !== t) return;
          f = false;
        } else for (; !(f = (e = i.call(t)).done) && (a.push(e.value), a.length !== l); f = true) ;
      } catch (r2) {
        o = true, n = r2;
      } finally {
        try {
          if (!f && null != t["return"] && (u = t["return"](), Object(u) !== u)) return;
        } finally {
          if (o) throw n;
        }
      }
      return a;
    }
  }
  function _arrayWithHoles3(arr) {
    if (Array.isArray(arr)) return arr;
  }
  function _typeof4(o) {
    "@babel/helpers - typeof";
    return _typeof4 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof4(o);
  }
  function _createForOfIteratorHelperLoose6(o, allowArrayLike) {
    var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"];
    if (it) return (it = it.call(o)).next.bind(it);
    if (Array.isArray(o) || (it = _unsupportedIterableToArray7(o)) || allowArrayLike && o && typeof o.length === "number") {
      if (it) o = it;
      var i = 0;
      return function() {
        if (i >= o.length) return { done: true };
        return { done: false, value: o[i++] };
      };
    }
    throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
  }
  function _unsupportedIterableToArray7(o, minLen) {
    if (!o) return;
    if (typeof o === "string") return _arrayLikeToArray7(o, minLen);
    var n = Object.prototype.toString.call(o).slice(8, -1);
    if (n === "Object" && o.constructor) n = o.constructor.name;
    if (n === "Map" || n === "Set") return Array.from(o);
    if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray7(o, minLen);
  }
  function _arrayLikeToArray7(arr, len) {
    if (len == null || len > arr.length) len = arr.length;
    for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
    return arr2;
  }
  function ownKeys3(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function(r2) {
        return Object.getOwnPropertyDescriptor(e, r2).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread3(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys3(Object(t), true).forEach(function(r2) {
        _defineProperty3(e, r2, t[r2]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys3(Object(t)).forEach(function(r2) {
        Object.defineProperty(e, r2, Object.getOwnPropertyDescriptor(t, r2));
      });
    }
    return e;
  }
  function _defineProperty3(obj, key, value) {
    key = _toPropertyKey4(key);
    if (key in obj) {
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
    } else {
      obj[key] = value;
    }
    return obj;
  }
  function _toPropertyKey4(arg) {
    var key = _toPrimitive4(arg, "string");
    return _typeof4(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive4(input, hint) {
    if (_typeof4(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof4(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  var DEFAULT_OPTIONS = {
    schemaPropertyValueForMissingColumn: void 0,
    schemaPropertyValueForUndefinedCellValue: void 0,
    schemaPropertyValueForNullCellValue: null,
    schemaPropertyShouldSkipRequiredValidationForMissingColumn: function schemaPropertyShouldSkipRequiredValidationForMissingColumn() {
      return false;
    },
    // `getEmptyObjectValue(object, { path })` applies to both the top-level object
    // and any of its sub-objects.
    getEmptyObjectValue: function getEmptyObjectValue() {
      return null;
    },
    getEmptyArrayValue: function getEmptyArrayValue() {
      return null;
    },
    isColumnOriented: false,
    arrayValueSeparator: ","
  };
  function mapToObjects(data, schema, options) {
    if (options) {
      options = _objectSpread3(_objectSpread3({}, DEFAULT_OPTIONS), options);
    } else {
      options = DEFAULT_OPTIONS;
    }
    var _options = options, isColumnOriented = _options.isColumnOriented, rowIndexMap = _options.rowIndexMap;
    validateSchema(schema);
    if (isColumnOriented) {
      data = transpose(data);
    }
    var columns = data[0];
    var results = [];
    var errors = [];
    for (var i = 1; i < data.length; i++) {
      var result = read(schema, data[i], i, void 0, columns, errors, options);
      results.push(result);
    }
    if (rowIndexMap) {
      for (var _iterator = _createForOfIteratorHelperLoose6(errors), _step; !(_step = _iterator()).done; ) {
        var error = _step.value;
        error.row = rowIndexMap[error.row - 1] + 1;
      }
    }
    return {
      rows: results,
      errors
    };
  }
  function read(schema, row, rowIndex, path, columns, errors, options) {
    var object = {};
    var isEmptyObject = true;
    var createError = function createError2(_ref) {
      var column2 = _ref.column, value2 = _ref.value, errorMessage = _ref.error, reason = _ref.reason;
      var error = {
        error: errorMessage,
        row: rowIndex + 1,
        column: column2,
        value: value2
      };
      if (reason) {
        error.reason = reason;
      }
      if (schema[column2].type) {
        error.type = schema[column2].type;
      }
      return error;
    };
    var pendingRequiredChecks = [];
    var _loop = function _loop2() {
      var key = _Object$keys[_i];
      var schemaEntry = schema[key];
      var isNestedSchema = _typeof4(schemaEntry.type) === "object" && !Array.isArray(schemaEntry.type);
      var propertyPath = "".concat(path || "", ".").concat(schemaEntry.prop);
      var cellValue;
      var columnIndex = columns.indexOf(key);
      var isMissingColumn2 = columnIndex < 0;
      if (!isMissingColumn2) {
        cellValue = row[columnIndex];
      }
      var value2;
      var error;
      var reason;
      if (isNestedSchema) {
        value2 = read(schemaEntry.type, row, rowIndex, propertyPath, columns, errors, options);
      } else {
        if (isMissingColumn2) {
          value2 = options.schemaPropertyValueForMissingColumn;
        } else if (cellValue === void 0) {
          value2 = options.schemaPropertyValueForUndefinedCellValue;
        } else if (cellValue === null) {
          value2 = options.schemaPropertyValueForNullCellValue;
        } else if (Array.isArray(schemaEntry.type)) {
          var array = parseArray(cellValue, options.arrayValueSeparator).map(function(_value) {
            if (error) {
              return;
            }
            var result2 = parseValue(_value, schemaEntry, options);
            if (result2.error) {
              value2 = _value;
              error = result2.error;
              reason = result2.reason;
            }
            return result2.value;
          });
          if (!error) {
            var isEmpty = array.every(isEmptyValue);
            value2 = isEmpty ? options.getEmptyArrayValue(array, {
              path: propertyPath
            }) : array;
          }
        } else {
          var result = parseValue(cellValue, schemaEntry, options);
          error = result.error;
          reason = result.reason;
          value2 = error ? cellValue : result.value;
        }
      }
      if (!error && isEmptyValue(value2)) {
        if (schemaEntry.required) {
          pendingRequiredChecks.push({
            column: key,
            value: value2,
            isMissingColumn: isMissingColumn2
          });
        }
      }
      if (error) {
        errors.push(createError({
          column: key,
          value: value2,
          error,
          reason
        }));
      } else {
        if (isEmptyObject && !isEmptyValue(value2)) {
          isEmptyObject = false;
        }
        if (value2 !== void 0) {
          object[schemaEntry.prop] = value2;
        }
      }
    };
    for (var _i = 0, _Object$keys = Object.keys(schema); _i < _Object$keys.length; _i++) {
      _loop();
    }
    if (isEmptyObject) {
      return options.getEmptyObjectValue(object, {
        path
      });
    }
    for (var _i2 = 0, _pendingRequiredCheck = pendingRequiredChecks; _i2 < _pendingRequiredCheck.length; _i2++) {
      var _pendingRequiredCheck2 = _pendingRequiredCheck[_i2], column = _pendingRequiredCheck2.column, value = _pendingRequiredCheck2.value, isMissingColumn = _pendingRequiredCheck2.isMissingColumn;
      var skipRequiredValidation = isMissingColumn && options.schemaPropertyShouldSkipRequiredValidationForMissingColumn(column, {
        object
      });
      if (!skipRequiredValidation) {
        var required = schema[column].required;
        var isRequired = typeof required === "boolean" ? required : required(object);
        if (isRequired) {
          errors.push(createError({
            column,
            value,
            error: "required"
          }));
        }
      }
    }
    return object;
  }
  function parseValue(value, schemaEntry, options) {
    if (value === null) {
      return {
        value: null
      };
    }
    var result;
    if (schemaEntry.parse) {
      result = parseCustomValue(value, schemaEntry.parse);
    } else if (schemaEntry.type) {
      result = parseValueOfType(
        value,
        // Supports parsing array types.
        // See `parseArray()` function for more details.
        // Example `type`: String[]
        // Input: 'Barack Obama, "String, with, colons", Donald Trump'
        // Output: ['Barack Obama', 'String, with, colons', 'Donald Trump']
        Array.isArray(schemaEntry.type) ? schemaEntry.type[0] : schemaEntry.type,
        options
      );
    } else {
      result = {
        value
      };
    }
    if (result.error) {
      return result;
    }
    if (result.value !== null) {
      if (schemaEntry.oneOf && schemaEntry.oneOf.indexOf(result.value) < 0) {
        return {
          error: "invalid",
          reason: "unknown"
        };
      }
      if (schemaEntry.validate) {
        try {
          schemaEntry.validate(result.value);
        } catch (error) {
          return {
            error: error.message
          };
        }
      }
    }
    return result;
  }
  function parseCustomValue(value, parse2) {
    try {
      var parsedValue = parse2(value);
      if (parsedValue === void 0) {
        return {
          value: null
        };
      }
      return {
        value: parsedValue
      };
    } catch (error) {
      var result = {
        error: error.message
      };
      if (error.reason) {
        result.reason = error.reason;
      }
      return result;
    }
  }
  function parseValueOfType(value, type, options) {
    switch (type) {
      case String:
        return parseCustomValue(value, StringType);
      case Number:
        return parseCustomValue(value, NumberType);
      case Date:
        return parseCustomValue(value, function(value2) {
          return DateType(value2, {
            properties: options.properties
          });
        });
      case Boolean:
        return parseCustomValue(value, BooleanType);
      default:
        if (typeof type === "function") {
          return parseCustomValue(value, type);
        }
        throw new Error("Unsupported schema type: ".concat(type && type.name || type));
    }
  }
  function getBlock(string, endCharacter, startIndex) {
    var i = 0;
    var substring = "";
    var character;
    while (startIndex + i < string.length) {
      var _character = string[startIndex + i];
      if (_character === endCharacter) {
        return [substring, i];
      } else if (_character === '"') {
        var block = getBlock(string, '"', startIndex + i + 1);
        substring += block[0];
        i += '"'.length + block[1] + '"'.length;
      } else {
        substring += _character;
        i++;
      }
    }
    return [substring, i];
  }
  function parseArray(string, arrayValueSeparator) {
    var blocks = [];
    var index = 0;
    while (index < string.length) {
      var _getBlock = getBlock(string, arrayValueSeparator, index), _getBlock2 = _slicedToArray3(_getBlock, 2), substring = _getBlock2[0], length = _getBlock2[1];
      index += length + arrayValueSeparator.length;
      blocks.push(substring.trim());
    }
    return blocks;
  }
  var transpose = function transpose2(array) {
    return array[0].map(function(_, i) {
      return array.map(function(row) {
        return row[i];
      });
    });
  };
  function validateSchema(schema) {
    for (var _i3 = 0, _Object$keys2 = Object.keys(schema); _i3 < _Object$keys2.length; _i3++) {
      var key = _Object$keys2[_i3];
      var entry = schema[key];
      if (!entry.prop) {
        throw new Error('"prop" not defined for schema entry "'.concat(key, '".'));
      }
    }
  }
  function isEmptyValue(value) {
    return value === void 0 || value === null;
  }

  // work/importer/node_modules/read-excel-file/modules/read/schema/mapToObjects.legacy.js
  function _typeof5(o) {
    "@babel/helpers - typeof";
    return _typeof5 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof5(o);
  }
  function ownKeys4(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function(r2) {
        return Object.getOwnPropertyDescriptor(e, r2).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread4(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys4(Object(t), true).forEach(function(r2) {
        _defineProperty4(e, r2, t[r2]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys4(Object(t)).forEach(function(r2) {
        Object.defineProperty(e, r2, Object.getOwnPropertyDescriptor(t, r2));
      });
    }
    return e;
  }
  function _defineProperty4(obj, key, value) {
    key = _toPropertyKey5(key);
    if (key in obj) {
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
    } else {
      obj[key] = value;
    }
    return obj;
  }
  function _toPropertyKey5(arg) {
    var key = _toPrimitive5(arg, "string");
    return _typeof5(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive5(input, hint) {
    if (_typeof5(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof5(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function mapToObjectsLegacyBehavior(data, schema) {
    var options = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : {};
    var includeNullValues = options.includeNullValues, ignoreEmptyRows = options.ignoreEmptyRows, isColumnOriented = options.isColumnOriented, rowMap = options.rowMap;
    var defaultConversionOptions = {
      schemaPropertyValueForMissingColumn: void 0,
      schemaPropertyValueForUndefinedCellValue: void 0,
      schemaPropertyValueForNullCellValue: void 0,
      schemaPropertyShouldSkipRequiredValidationForMissingColumn: function schemaPropertyShouldSkipRequiredValidationForMissingColumn2(column, _ref) {
        var path = _ref.path;
        return false;
      },
      getEmptyObjectValue: function getEmptyObjectValue2(object, _ref2) {
        var path = _ref2.path;
        return path ? void 0 : null;
      },
      getEmptyArrayValue: function getEmptyArrayValue2() {
        return null;
      },
      arrayValueSeparator: ","
    };
    if (includeNullValues) {
      defaultConversionOptions.schemaPropertyValueForMissingColumn = null;
      defaultConversionOptions.schemaPropertyValueForUndefinedCellValue = null;
      defaultConversionOptions.schemaPropertyValueForNullCellValue = null;
      defaultConversionOptions.getEmptyObjectValue = function(object, _ref3) {
        var path = _ref3.path;
        return null;
      };
    }
    var result = mapToObjects(data, schema, _objectSpread4(_objectSpread4({}, defaultConversionOptions), {}, {
      rowIndexMap: rowMap,
      isColumnOriented
    }));
    if (ignoreEmptyRows !== false) {
      result.rows = result.rows.filter(function(_) {
        return _ !== defaultConversionOptions.getEmptyObjectValue(_, {
          path: void 0
        });
      });
    }
    return result;
  }

  // work/importer/node_modules/read-excel-file/modules/read/schema/mapToObjects.spreadsheet.js
  function _typeof6(o) {
    "@babel/helpers - typeof";
    return _typeof6 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof6(o);
  }
  var _excluded = ["schemaPropertyValueForEmptyCell"];
  function ownKeys5(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function(r2) {
        return Object.getOwnPropertyDescriptor(e, r2).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread5(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys5(Object(t), true).forEach(function(r2) {
        _defineProperty5(e, r2, t[r2]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys5(Object(t)).forEach(function(r2) {
        Object.defineProperty(e, r2, Object.getOwnPropertyDescriptor(t, r2));
      });
    }
    return e;
  }
  function _defineProperty5(obj, key, value) {
    key = _toPropertyKey6(key);
    if (key in obj) {
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
    } else {
      obj[key] = value;
    }
    return obj;
  }
  function _toPropertyKey6(arg) {
    var key = _toPrimitive6(arg, "string");
    return _typeof6(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive6(input, hint) {
    if (_typeof6(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof6(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function _objectWithoutProperties(source, excluded) {
    if (source == null) return {};
    var target = _objectWithoutPropertiesLoose(source, excluded);
    var key, i;
    if (Object.getOwnPropertySymbols) {
      var sourceSymbolKeys = Object.getOwnPropertySymbols(source);
      for (i = 0; i < sourceSymbolKeys.length; i++) {
        key = sourceSymbolKeys[i];
        if (excluded.indexOf(key) >= 0) continue;
        if (!Object.prototype.propertyIsEnumerable.call(source, key)) continue;
        target[key] = source[key];
      }
    }
    return target;
  }
  function _objectWithoutPropertiesLoose(source, excluded) {
    if (source == null) return {};
    var target = {};
    var sourceKeys = Object.keys(source);
    var key, i;
    for (i = 0; i < sourceKeys.length; i++) {
      key = sourceKeys[i];
      if (excluded.indexOf(key) >= 0) continue;
      target[key] = source[key];
    }
    return target;
  }
  function mapToObjectsSpreadsheetBehavior(mapToObjects2, data, schema) {
    var options = arguments.length > 3 && arguments[3] !== void 0 ? arguments[3] : {};
    var schemaPropertyValueForEmptyCell = options.schemaPropertyValueForEmptyCell, restOptions = _objectWithoutProperties(options, _excluded);
    return mapToObjects2(data, schema, _objectSpread5(_objectSpread5({}, restOptions), {}, {
      schemaPropertyValueForNullCellValue: schemaPropertyValueForEmptyCell
    }));
  }

  // work/importer/node_modules/read-excel-file/modules/read/schema/convertMapToSchema.js
  function _typeof7(o) {
    "@babel/helpers - typeof";
    return _typeof7 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof7(o);
  }
  function convertMapToSchema(map2) {
    var schema = {};
    for (var _i = 0, _Object$keys = Object.keys(map2); _i < _Object$keys.length; _i++) {
      var key = _Object$keys[_i];
      var prop = map2[key];
      var type = void 0;
      if (_typeof7(prop) === "object") {
        prop = Object.keys(map2[key])[0];
        type = convertMapToSchema(map2[key][prop]);
      }
      schema[key] = {
        prop
      };
      if (type) {
        schema[key].type = type;
      }
    }
    return schema;
  }

  // work/importer/node_modules/read-excel-file/modules/read/readXlsxFileContents.js
  function _typeof8(o) {
    "@babel/helpers - typeof";
    return _typeof8 = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o2) {
      return typeof o2;
    } : function(o2) {
      return o2 && "function" == typeof Symbol && o2.constructor === Symbol && o2 !== Symbol.prototype ? "symbol" : typeof o2;
    }, _typeof8(o);
  }
  var _excluded2 = ["schema", "map"];
  function ownKeys6(e, r) {
    var t = Object.keys(e);
    if (Object.getOwnPropertySymbols) {
      var o = Object.getOwnPropertySymbols(e);
      r && (o = o.filter(function(r2) {
        return Object.getOwnPropertyDescriptor(e, r2).enumerable;
      })), t.push.apply(t, o);
    }
    return t;
  }
  function _objectSpread6(e) {
    for (var r = 1; r < arguments.length; r++) {
      var t = null != arguments[r] ? arguments[r] : {};
      r % 2 ? ownKeys6(Object(t), true).forEach(function(r2) {
        _defineProperty6(e, r2, t[r2]);
      }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys6(Object(t)).forEach(function(r2) {
        Object.defineProperty(e, r2, Object.getOwnPropertyDescriptor(t, r2));
      });
    }
    return e;
  }
  function _defineProperty6(obj, key, value) {
    key = _toPropertyKey7(key);
    if (key in obj) {
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
    } else {
      obj[key] = value;
    }
    return obj;
  }
  function _toPropertyKey7(arg) {
    var key = _toPrimitive7(arg, "string");
    return _typeof8(key) === "symbol" ? key : String(key);
  }
  function _toPrimitive7(input, hint) {
    if (_typeof8(input) !== "object" || input === null) return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== void 0) {
      var res = prim.call(input, hint || "default");
      if (_typeof8(res) !== "object") return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function _objectWithoutProperties2(source, excluded) {
    if (source == null) return {};
    var target = _objectWithoutPropertiesLoose2(source, excluded);
    var key, i;
    if (Object.getOwnPropertySymbols) {
      var sourceSymbolKeys = Object.getOwnPropertySymbols(source);
      for (i = 0; i < sourceSymbolKeys.length; i++) {
        key = sourceSymbolKeys[i];
        if (excluded.indexOf(key) >= 0) continue;
        if (!Object.prototype.propertyIsEnumerable.call(source, key)) continue;
        target[key] = source[key];
      }
    }
    return target;
  }
  function _objectWithoutPropertiesLoose2(source, excluded) {
    if (source == null) return {};
    var target = {};
    var sourceKeys = Object.keys(source);
    var key, i;
    for (i = 0; i < sourceKeys.length; i++) {
      key = sourceKeys[i];
      if (excluded.indexOf(key) >= 0) continue;
      target[key] = source[key];
    }
    return target;
  }
  function readXlsxFileContents(entries, xml, _ref) {
    var schema = _ref.schema, map2 = _ref.map, options = _objectWithoutProperties2(_ref, _excluded2);
    if (!schema && map2) {
      schema = convertMapToSchema(map2);
    }
    var result = readXlsx(entries, xml, _objectSpread6(_objectSpread6({}, options), {}, {
      properties: schema || options.properties
    }));
    if (schema) {
      return mapToObjectsSpreadsheetBehavior(mapToObjectsLegacyBehavior, result.data, schema, _objectSpread6(_objectSpread6({}, options), {}, {
        properties: result.properties
      }));
    }
    return result;
  }

  // work/importer/node_modules/read-excel-file/modules/read/readXlsxFileBrowser.js
  function readXlsxFile(file) {
    var options = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : {};
    return unpackXlsxFile(file).then(function(entries) {
      return readXlsxFileContents(entries, xmlBrowser_default, options);
    });
  }

  // <stdin>
  function parse(rows) {
    const [header, ...body] = rows;
    const keys = ["\u8AB2\u7A0B\u4EE3\u78BC", "\u8AB2\u7A0B\u540D\u7A31", "\u6388\u8AB2\u6559\u5E2B", "\u914D\u5C0D\u65B9\u5F0F", "\u6700\u8FD1\u4E00\u7B46 GPA", "\u6210\u7E3E\u5B78\u671F", "\u6B77\u5E74\u52A0\u6B0A GPA", "\u540C\u540D\u53C3\u8003 GPA", "\u6B77\u5E74\u7B46\u6578", "\u4FEE\u5225", "\u5B78\u5206", "\u7BC0\u6B21", "\u6B77\u5E74\u5404\u5B78\u671F GPA\uFF08\u540C\u540D\u50C5\u4F9B\u53C3\u8003\uFF09"];
    const idx = keys.map((k) => header.indexOf(k));
    if (idx.includes(-1)) throw Error("\u8ACB\u4F7F\u7528\u5168\u6821 GPA \u6BD4\u5C0D\u8868\u7684\u539F\u59CB\u6B04\u540D");
    const data = /* @__PURE__ */ Object.create(null);
    for (const row of body) {
      const [code, name, teacher, method, latest, semester, avg, other, count, type, credits, time, hist] = idx.map((i) => row[i]);
      if (!/^[A-Z0-9_-]{3,80}$/.test(code || "") || !name || Object.hasOwn(data, code)) throw Error("\u8AB2\u865F\u91CD\u8907\u6216\u7121\u6548 " + code);
      for (const v of [latest, avg, other]) if (v != null && (!Number.isFinite(v) || v < 0 || v > 4.3)) throw Error(code + " GPA \u683C\u5F0F\u932F\u8AA4");
      data[code] = { name, teacher, method, latest, semester, avg, other, count, type, credits, time, hist };
    }
    if (!body.length) throw Error("\u67E5\u7121\u8AB2\u7A0B");
    return data;
  }
  var el = (id) => document.getElementById(id);
  var demoData = [{ course_no: "EX1001001", semester: 1132, grades: { "A+": 10, A: 10, B: 10 } }, { course_no: "EX1001001", semester: 1142, grades: { "A+": 12, A: 8, B: 10 } }, { course_no: "EX2001001", semester: 1142, grades: { A: 18, B: 12 } }];
  function convert(rows) {
    const weights = { "A+": 4.3, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, D: 1, E: 0, X: 0 };
    const data = /* @__PURE__ */ Object.create(null), seen = /* @__PURE__ */ new Set();
    if (!Array.isArray(rows) || !rows.length) throw Error("\u9700\u8981\u975E\u7A7A\u767D\u7684\u6210\u7E3E\u9663\u5217");
    for (let { course_no: k, semester: s, grades: g } of rows) {
      if (typeof k !== "string" || !/^[A-Z0-9_-]{3,80}$/.test(k) || !/^\d{3}[12]$/.test(s) || seen.has(k + ":" + s)) throw Error("\u8AB2\u865F\u6216\u5B78\u671F\u7121\u6548\uFF0C\u6216\u6709\u91CD\u8907\u7D00\u9304");
      seen.add(k + ":" + s);
      if (typeof g === "string") g = JSON.parse(g);
      let n = 0, p = 0;
      for (const [key, v] of Object.entries(g)) {
        if (!Object.hasOwn(weights, key) || !Number.isSafeInteger(v) || v < 0 || v > 1e6) throw Error("\u8ACB\u6AA2\u67E5\u7B49\u7B2C\u53CA\u4EBA\u6578");
        n += v;
        p += weights[key] * v;
      }
      if (!n) continue;
      const a = data[k] ??= { n: 0, p: 0, h: [] };
      a.n += n;
      a.p += p;
      a.h.push(String(s).slice(0, 3) + "-" + String(s).slice(-1) + "  " + (p / n).toFixed(2) + "\uFF08" + n + " \u4EBA\uFF09");
    }
    for (let a of Object.values(data)) {
      a.avg = a.p / a.n;
      a.hist = a.h.sort().reverse().join(" \uFF0F ");
      a.method = "\u540C\u8AB2\u865F";
      delete a.h;
      delete a.p;
      delete a.n;
    }
    if (!Object.keys(data).length) throw Error("\u67E5\u7121\u6709\u6548\u6210\u7E3E");
    return data;
  }
  var stats = (d) => el("stats").textContent = Object.keys(d).length + " \u9580\u8AB2\u5DF2\u532F\u5165";
  chrome.storage.local.get("bookData").then((v) => stats(v.bookData || {}));
  el("file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      if (f.size > 1e7) throw Error("\u8ACB\u9078\u64C7 10 MB \u4EE5\u5167\u7684\u6A94\u6848");
      const bookData = /\.xlsx$/i.test(f.name) ? parse(await readXlsxFile(f)) : convert(JSON.parse(await f.text()));
      await chrome.storage.local.set({ bookData });
      stats(bookData);
      el("msg").textContent = "\u5DF2\u66F4\u65B0\uFF0C\u56DE\u5230\u8AB2\u67E5\u9801\u6ED1\u904E\u8AB2\u540D\u5373\u53EF\u67E5\u770B\u3002";
    } catch (err2) {
      el("msg").textContent = "\u672A\u66F4\u65B0\uFF0C\u8ACB\u6AA2\u67E5\u6A94\u6848\u683C\u5F0F\u3002" + err2.message.slice(0, 90);
    }
    e.target.value = "";
  };
  el("clear").onclick = async () => {
    if (confirm("\u6E05\u9664\u9019\u500B\u700F\u89BD\u5668\u4E2D\u7684\u532F\u5165\u8CC7\u6599\uFF1F")) {
      await chrome.storage.local.remove("bookData");
      stats({});
      el("msg").textContent = "\u5DF2\u6E05\u9664";
    }
  };
  el("sample").href = URL.createObjectURL(new Blob([JSON.stringify(demoData, null, 2)], { type: "application/json" }));
  el("preview").onclick = () => {
    el("demo").hidden = !el("demo").hidden;
    el("preview").textContent = el("demo").hidden ? "\u958B\u555F\u793A\u7BC4" : "\u95DC\u9589\u793A\u7BC4";
  };
})();
