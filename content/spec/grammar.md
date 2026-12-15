---
title: Odin's Grammar
summary: Odin's Grammar expressed in EBNF
---

The grammar of the Odin programming language, expressed in EBNF.

This grammar is strict and only describes the programs the compiler accepts without errors. Implementations of the compiler's parser are allowed to (and should try to) accept more than this so that they can report errors well, even leaving some syntax checks to the semantic checker.

Where a rule is not trivially expressible in EBNF, it is stated in prose next to the productions it affects.

## Notation

The grammar is written in Extended Backus-Naur Form. Its notation is itself described here in EBNF.

```txt
Production  = production_name "=" [ Expression ] ";" ;
Expression  = Alternative { "|" Alternative } ;
Alternative = Term { Term } ;
Term        = production_name | token [ "…" token ] | Group | Option | Repetition ;
Group       = "(" Expression ")" ;
Option      = "[" Expression "]" ;
Repetition  = "{" Expression "}" ;
```

- A token is a literal string between double quotes (`"if"`) or single quotes (`'"'`). Quoted tokens have no escape sequences. `"\"` is a single backslash.
- `a … b` is the set of characters from `a` to `b` inclusive.
- `[ x ]` means zero or one `x`, and `{ x }` means zero or more `x`.
- `/* … */` is a comment.
- Lexical productions are named in `UPPER_CASE`. Syntax productions are named in `Ada_Case`.

## Lexical Grammar

Source code is Unicode text encoded in UTF-8. A byte order mark is ignored at the start of a file and is an error anywhere else. The NUL character is not allowed.

```txt
NEWLINE        = /* the Unicode code point U+000A */ ;
ANY_CHAR       = /* any Unicode code point */ ;
UNICODE_CHAR   = /* any Unicode code point except NEWLINE */ ;
UNICODE_LETTER = /* a Unicode code point in the general category Lu, Ll, Lt, Lm, or Lo */ ;
UNICODE_DIGIT  = /* a Unicode code point in the general category Nd */ ;

LETTER         = "a" … "z" | "A" … "Z" | "_" | UNICODE_LETTER ;
DIGIT          = "0" … "9" ;
BIN_DIGIT      = "0" | "1" ;
OCT_DIGIT      = "0" … "7" ;
DOZ_DIGIT      = "0" … "9" | "a" | "b" | "A" | "B" ;
HEX_DIGIT      = "0" … "9" | "a" … "f" | "A" … "F" ;
```

Spaces (U+0020), horizontal tabs (U+0009), carriage returns (U+000D), and newlines separate tokens. Newlines are also significant (see [Semicolons](#semicolons)).

### Comments

```txt
LINE_COMMENT  = ( "//" | "#!" ) { UNICODE_CHAR } ;
BLOCK_COMMENT = "/*" { BLOCK_COMMENT | ANY_CHAR } "*/" ;
```

Block comments nest. A `/*` inside a block comment opens another one and the comment ends at the `*/` that matches the first `/*`. Comments are not tokens. A block comment that spans lines does not insert a semicolon.

### File tags

```txt
FILE_TAG = "#+" { UNICODE_CHAR } ;
```

A file tag is a line that starts with `#+`, such as `#+build linux` or `#+private file`. It ends at the end of the line, or at a `/` that begins a comment. File tags must appear before the `package` clause.

### Identifiers and keywords

```txt
IDENT = LETTER { LETTER | DIGIT | UNICODE_DIGIT } ;
```

An identifier must not be one of the following keywords.

```txt
asm          auto_cast    bit_field    bit_set      break        case
cast         context      continue     defer        distinct     do
dynamic      else         enum         fallthrough  for          foreign
if           import       in           map          matrix       not_in
or_break     or_continue  or_else      or_return    package      proc
return       struct       switch       transmute    typeid       union
using        when         where
```

`nil`, `true`, `false`, and the names of the built-in types and procedures are ordinary identifiers.

### Operators and punctuation

```txt
+      -      *      /      %      %%     &      |      ~      &~
<<     >>     &&     ||     !      **     ==     !=     <      >
<=     >=     =      +=     -=     *=     /=     %=     %%=    &=
|=     ~=     &~=    <<=    >>=    &&=    ||=    ->     ---    ?
^      @      $      #      (      )      [      ]      {      }
,      ;      :      .      ..     ..=    ..<    \
```

`++` and `--` are tokens but not operators. Using them is an error.

The `\` token consumes the newline that follows it, preventing an implicit semicolon from being inserted there. Only whitespace can follow the `\` on its line. Unlike a backslash in C, it does not splice lines or tokens together.

### Integer literals

```txt
INT_LIT              = DECIMAL_LIT | BINARY_LIT | OCTAL_LIT | EXPLICIT_DECIMAL_LIT
                     | DOZENAL_LIT | HEX_LIT ;

DECIMAL_LIT          = DIGIT { DIGIT | "_" } ;
BINARY_LIT           = "0b" { "_" } BIN_DIGIT { BIN_DIGIT | "_" } ;
OCTAL_LIT            = "0o" { "_" } OCT_DIGIT { OCT_DIGIT | "_" } ;
EXPLICIT_DECIMAL_LIT = "0d" { "_" } DIGIT { DIGIT | "_" } ;
DOZENAL_LIT          = "0z" { "_" } DOZ_DIGIT { DOZ_DIGIT | "_" } ;
HEX_LIT              = "0x" { "_" } HEX_DIGIT { HEX_DIGIT | "_" } ;
```

A leading `0` does not make a literal octal. `0755` is the decimal number 755.

### Floating-point literals

```txt
FLOAT_LIT         = DECIMAL_FLOAT_LIT | HEX_FLOAT_LIT ;

DECIMAL_FLOAT_LIT = DECIMAL_LIT "." { DIGIT | "_" } [ EXPONENT ]
                  | DECIMAL_LIT EXPONENT
                  | "." DIGIT { DIGIT | "_" } [ EXPONENT ] ;
EXPONENT          = ( "e" | "E" ) [ "+" | "-" ] { "_" } DIGIT { DIGIT | "_" } ;

HEX_FLOAT_LIT     = "0h" HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT
                    [ HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT
                      [ HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT
                        HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT HEX_FLOAT_DIGIT ] ]
                    { "_" } ;
HEX_FLOAT_DIGIT   = { "_" } HEX_DIGIT ;
```

A `.` directly followed by another `.` is not part of a number. For example, `0..<5` is the tokens `0`, `..<`, and `5`.

A hexadecimal float has exactly 4, 8, or 16 hexadecimal digits, equating to a 16-bit, 32-bit, or 64-bit IEEE-754 value.

### Imaginary literals

```txt
IMAG_LIT = ( DECIMAL_LIT | DECIMAL_FLOAT_LIT ) ( "i" | "j" | "k" ) ;
```

### Rune literals

```txt
RUNE_LIT  = "'" ( RUNE_CHAR | ESCAPE ) "'" ;
RUNE_CHAR = /* any UNICODE_CHAR except "'" and "\" */ ;

ESCAPE    = "\" ( "a" | "b" | "e" | "f" | "n" | "r" | "t" | "v" | "\" | "'" | '"'
                | OCT_DIGIT OCT_DIGIT OCT_DIGIT
                | "x" HEX_DIGIT HEX_DIGIT
                | "u" HEX_DIGIT HEX_DIGIT HEX_DIGIT HEX_DIGIT
                | "U" HEX_DIGIT HEX_DIGIT HEX_DIGIT HEX_DIGIT
                      HEX_DIGIT HEX_DIGIT HEX_DIGIT HEX_DIGIT ) ;
```

An octal escape is at most `\377` and a `\U` escape is at most `\U0010FFFF`.

### String literals

```txt
STRING_LIT                = INTERPRETED_STRING | RAW_STRING
                          | TRIPLE_INTERPRETED_STRING | TRIPLE_RAW_STRING ;

INTERPRETED_STRING        = '"' { STRING_CHAR | ESCAPE } '"' ;
STRING_CHAR               = /* any UNICODE_CHAR except '"' and "\" */ ;
RAW_STRING                = "`" { RAW_CHAR } "`" ;
RAW_CHAR                  = /* any ANY_CHAR except "`" */ ;
TRIPLE_INTERPRETED_STRING = '"""' { TRIPLE_CHAR | ESCAPE } '"""' ;
TRIPLE_CHAR               = /* any ANY_CHAR except "\" */ ;
TRIPLE_RAW_STRING         = "```" { ANY_CHAR } "```" ;
```

Raw and triple-quoted strings can span multiple lines. A triple-quoted string ends at the first closing `"""` or ```` ``` ````, and one that spans lines follows these rules:

- The rest of the opening delimiter's line must contain only spaces and tabs.
- The closing delimiter's line must contain only spaces and tabs before it (they are the string's indentation).
- Each line in between that is not blank must start with exactly that indentation.

The string's value is the lines in between, without the indentation and without the newline before the closing delimiter.

### Semicolons

Statements and declarations are terminated by `;`. Most of these are not written. The tokenizer inserts a semicolon at a newline, or at the end of the file, when the last token on the line is one of:

- an identifier, or an integer, float, imaginary, rune, or string literal
- one of the keywords `break`, `continue`, `fallthrough`, `return`, `or_return`, `or_break`, `or_continue`, `context`, or `typeid`
- one of the tokens `---`, `?`, `^`, `!`, `)`, `]`, or `}`
- `++` or `--`

A comment after the last token on the line does not change this. An inserted semicolon is called an implicit semicolon.

Some of the rules below refer to *restricted* code. Restricted code is:

- the header of an `if`, `when`, `for`, or `switch` statement, up to its body
- a `where` clause
- a `bit_field` type, including its bit widths
- a type, wherever the grammar expects a `Type`, except a `map` key and a `bit_set` element
- the names of the first group of a parameter list (they are read as types until the `:`)

Code inside a grouping within restricted code is not restricted. The groupings are:

- the parentheses of a parenthesized expression, a parameter list, an attribute, or `#unroll(…)`
- the brackets of an index expression, a slice expression, or an array length
- the parentheses of call arguments
- braces

The brackets of `[?]`, `map[…]`, `bit_set[…]`, `matrix[…]`, and `[dynamic; …]`, and the parentheses of `struct` and `union` parameters and of results, are not groupings.

The syntax grammar below treats implicit semicolons as `";"`, with the following exceptions:

1. An implicit semicolon is ignored when the innermost enclosing grouping is:
   - the parentheses of a parenthesized expression
   - the brackets of an index expression, a slice expression, or an array length, unless that grouping is directly in restricted code
   - the parentheses of a parameter list, an attribute, or `#unroll(…)`, unless that grouping is directly in restricted code

   It is not ignored inside call arguments or braces. It is never ignored right after restricted code (such as a type) or right after the `}` that closes a procedure body.
2. In a comma-separated list between parentheses or braces (such as call arguments, compound literal elements, fields, or parameters), an implicit semicolon after the last item, right before the closing `)` or `}`, is ignored. A comma is still required between items.
3. An implicit semicolon is ignored when the next token is on the next line and is:
   - the `{` that opens the body of an `if`, `when`, or `for` statement, of a procedure literal, of a `struct`, `union`, `enum`, or `bit_field` type, or of a `foreign` block
   - `where`, in a procedure literal or a `struct` or `union` type
   - `else`, after the body of an `if` or `when` statement
4. An implicit semicolon is ignored before the `{` of a `switch` body, and before the `[` and `{` of an `asm` template, even with blank lines in between.
5. An implicit semicolon is ignored right after an attribute, and right after a unary `!`.
6. The `;` that terminates a statement or a declaration is allowed to be omitted before a closing `)` or `}`, before a token on a later line, or at the end of the file. This applies when no implicit semicolon was inserted, such as after a trailing comma or a block comment that spans lines.

The clauses of `if`, `for`, and `switch` headers must be separated by a written `;`, and so must the parts of `[dynamic; N]T` and `bit_set[E; T]`. An implicit semicolon there is an error.

## Syntax Grammar

### Directives

A directive is written as `#` followed by an identifier, such as `#partial`. The `#` and the identifier are separate tokens. `# partial` is the same directive. In this grammar a directive is written as one token. `"#partial"` stands for `"#"` followed by the identifier `partial`.

### Source files

```txt
Source_File         = { FILE_TAG } "package" IDENT ";" { Top_Level_Decl } ;

Top_Level_Decl      = ";"
                    | { Attribute } ( Value_Decl | Import_Decl | Foreign_Import_Decl | Foreign_Block ) ";"
                    | Directive_Stmt ";"
                    | Top_Level_When_Stmt ;

Top_Level_When_Stmt = "when" Expr Top_Level_Body
                      [ "else" ( Top_Level_When_Stmt | Top_Level_Body ) ] ;
Top_Level_Body      = "{" { Top_Level_Decl } "}" | "do" Top_Level_Decl ;

Import_Decl         = "import" [ IDENT ] STRING_LIT ;
Foreign_Import_Decl = "foreign" "import" [ IDENT ]
                      ( STRING_LIT | "{" Expr { "," Expr } [ "," ] "}" ) ;

Foreign_Block       = "foreign" [ IDENT ] "{" { Foreign_Decl } "}" ;
Foreign_Decl        = ";"
                    | { Attribute } Value_Decl ";"
                    | Foreign_When_Stmt ;
Foreign_When_Stmt   = "when" Expr Foreign_Body [ "else" ( Foreign_When_Stmt | Foreign_Body ) ] ;
Foreign_Body        = "{" { Foreign_Decl } "}" | "do" Foreign_Decl ;

Attribute           = "@" IDENT
                    | "@" "(" [ Attribute_Elem { "," Attribute_Elem } [ "," ] ] ")" ;
Attribute_Elem      = IDENT [ "=" Expr ] ;
```

The package name must not be `_`, and the name of a foreign import must not be `_`. Imports and foreign imports are only allowed at file scope, and an import must not be inside a `when` statement. The `system` collection must only be used by a foreign import.

### Declarations

```txt
Value_Decl = Ident_List ":" Type
           | Ident_List ":" [ Type ] "=" Expr_List
           | Ident_List ":" [ Type ] ":" Expr_List ;

Ident_List = IDENT { "," IDENT } ;
Expr_List  = Expr { "," Expr } ;
```

A declaration with `::` (or `: T :`) declares constants. One with `:=` (or `: T =`, or `: T`) declares variables.

A declaration must not have more values than names. A constant declaration has a value for every name, and so does every declaration at file scope.

### Statements

```txt
Block           = "{" { Stmt } "}" ;

Stmt            = ";"
                | Block
                | Non_Block_Stmt ;

Non_Block_Stmt  = Simple_Stmt ";"
                | Attribute { Attribute } Value_Decl ";"
                | { Attribute } Foreign_Block ";"
                | Using_Stmt ";"
                | Using_Decl ";"
                | Return_Stmt ";"
                | Branch_Stmt ";"
                | Directive_Stmt ";"
                | Inlining_Expr ";"
                | If_Stmt
                | When_Stmt
                | For_Stmt
                | Switch_Stmt
                | Labeled_Stmt
                | Defer_Stmt
                | Checked_Stmt ;

Simple_Stmt     = Expr_Stmt | Assign_Stmt | Value_Decl ;
Expr_Stmt       = Expr ;
Assign_Stmt     = Expr_List Assign_Op Expr_List ;
Assign_Op       = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "%%="
                | "&=" | "|=" | "~=" | "&~=" | "<<=" | ">>=" | "&&=" | "||=" ;

Using_Stmt      = "using" Expr_List ;
Using_Decl      = "using" Value_Decl ;
Return_Stmt     = "return" [ Expr { "," Expr } [ "," ] ] ;
Branch_Stmt     = "break" [ IDENT ] | "continue" [ IDENT ] | "fallthrough" ;

Directive_Stmt  = ( "#assert" | "#panic" ) Arguments ;

Defer_Stmt      = "defer" ( Block | Deferrable_Stmt ) ;
Deferrable_Stmt = Expr_Stmt ";"
                | Assign_Stmt ";"
                | Directive_Stmt ";"
                | Inlining_Expr ";"
                | If_Stmt
                | When_Stmt
                | For_Stmt
                | Switch_Stmt
                | Labeled_Stmt
                | Checked_Stmt ;

Labeled_Stmt    = Label ( Block | If_Stmt | For_Stmt | Switch_Stmt )
                | "#partial" Label ( Value_Switch | Type_Switch )
                | "#reverse" Label "for" Range_Header Body ;
Label           = IDENT ":" ;
```

A `using` declaration declares a single variable and is only allowed inside a procedure. A `using` statement is only allowed in a file with the tag `#+feature using-stmt`.

A statement that starts with an expression (a `Simple_Stmt`) must begin with an identifier, a literal, `context`, `proc`, `asm`, `(`, `^`, or one of the unary operators `+`, `-`, `~`, `!`, and `&`.

#### Bounds and type-assertion checks

```txt
Checked_Stmt    = Check_Directive
                  ( Block
                  | If_Stmt
                  | When_Stmt
                  | For_Stmt
                  | Switch_Stmt
                  | Labeled_Stmt
                  | Defer_Stmt
                  | Return_Stmt ";"
                  | Assign_Stmt ";"
                  | { Attribute } Var_Decl ";"
                  | Checked_Stmt ) ;
Check_Directive = "#bounds_check" | "#no_bounds_check" | "#type_assert" | "#no_type_assert" ;

Var_Decl        = Ident_List ":" Type
                | Ident_List ":" [ Type ] "=" Expr_List ;
```

A directive must not be applied more than once to a statement, and `#bounds_check` and `#no_bounds_check` (or `#type_assert` and `#no_type_assert`) must not be applied together.

#### `if` and `when`

```txt
If_Stmt   = "if" [ [ Simple_Stmt ] ";" ] Expr Body
            [ "else" ( If_Stmt | Block | Do_Body ) ] ;

When_Stmt = "when" Expr Body
            [ "else" ( When_Stmt | Block | Do_Body ) ] ;

Body      = Block | Do_Body ;
Do_Body   = "do" Non_Block_Stmt ;
```

The statement after `do` must start on the same line as the `if`, `when`, `for`, or `else` that it belongs to.

#### `for`

```txt
For_Stmt     = "for" [ For_Header ] Body
             | "#reverse" "for" Range_Header Body
             | "#unroll" [ Unroll_Args ] "for" Range_Header Body
             | "#unroll" Unroll_Args "for" [ For_Header ] Body ;

For_Header   = Expr
             | For_Clause
             | Range_Header ;

For_Clause   = ";" [ Expr ] ";" [ Simple_Stmt ]
             | Simple_Stmt ";" ( Expr ";" [ Simple_Stmt ] | ";" Simple_Stmt ) ;

Range_Header = Range_Var { "," Range_Var } "in" Range_Expr
             | Simple_Stmt ";" IDENT { "," Range_Var } "in" Range_Expr ;
Range_Var    = [ "&" ] IDENT ;

Unroll_Args  = "(" Unroll_Arg { "," Unroll_Arg } [ "," ] ")" ;
Unroll_Arg   = Expr | IDENT "=" Expr ;
```

A `for` loop with an initial statement must also have a condition or a post statement. `#unroll` on a loop that is not a range loop must have a count of 1.

#### `switch`

```txt
Switch_Stmt  = [ "#partial" ] ( Value_Switch | Type_Switch ) ;

Value_Switch = "switch" [ Expr | Simple_Stmt ";" [ Expr ] ] "{" { Value_Case } "}" ;
Value_Case   = "case" [ Range_Expr { "," Range_Expr } ] ":" { Stmt } ;

Type_Switch  = "switch" [ "&" ] IDENT "in" Expr "{" { Type_Case } "}" ;
Type_Case    = "case" [ Type { "," Type } ] ":" { Stmt } ;
```

### Expressions

```txt
Expr            = Or_Else_Expr [ Ternary_Op Expr ] ;
Ternary_Op      = "?" Expr ":" | "if" Expr "else" | "when" Expr "else" ;
Or_Else_Expr    = Or_Else_Operand { "or_else" Or_Else_Operand } ;
Or_Else_Operand = Or_Expr | Branch_Expr ;
Or_Expr         = And_Expr { "||" And_Expr } ;
And_Expr        = Cmp_Expr { "&&" Cmp_Expr } ;
Cmp_Expr        = Add_Expr { Cmp_Op Add_Expr } ;
Add_Expr        = Mul_Expr { Add_Op Mul_Expr } ;
Mul_Expr        = Unary_Expr { Mul_Op Unary_Expr } ;

Cmp_Op          = "==" | "!=" | "<" | ">" | "<=" | ">=" ;
Add_Op          = "+" | "-" | "|" | "~" | "in" | "not_in" ;
Mul_Op          = "*" | "/" | "%" | "%%" | "&" | "&~" | "<<" | ">>" ;

Range_Expr      = Expr | Or_Expr ( "..<" | "..=" ) Or_Expr ;
```

Binary operators of the same precedence associate to the left. The table lists them from lowest to highest precedence.

| Precedence | Operators                                  |
|------------|--------------------------------------------|
| 1          | `?:` `if else` `when else` `or_else`       |
| 2          | `..<` `..=` (only in a `Range_Expr`)       |
| 3          | `\|\|`                                     |
| 4          | `&&`                                       |
| 5          | `==` `!=` `<` `>` `<=` `>=`                |
| 6          | `+` `-` `\|` `~` `in` `not_in`             |
| 7          | `*` `/` `%` `%%` `&` `&~` `<<` `>>`        |

In restricted code (see [Semicolons](#semicolons)), `in` and `not_in` are not binary operators, except in the header of an `if` or `when` statement.

```txt
Unary_Expr      = Primary_Expr
                | Unary_Op Unary_Expr
                | ( "cast" | "transmute" ) "(" Type ")" Cast_Operand
                | "auto_cast" Cast_Operand
                | "." IDENT
                | Inlining_Expr ;
Unary_Op        = "+" | "-" | "~" | "&" | "!" | "**" ;

Inlining_Expr   = ( "#force_inline" | "#force_no_inline" ) ( Call_Expr | Proc_Lit )
                | "#must_tail" Call_Expr ;
Call_Expr       = ( Primary_Expr Arguments | "(" Call_Expr ")" ) { Or_Branch } ;

Primary_Expr    = Operand { Selector | Arguments | Arrow_Call | Index | Slice | Matrix_Index | "^" } ;
Branch_Expr     = Primary_Expr Or_Branch { Or_Branch } ;
Cast_Operand    = Unary_Expr | Branch_Expr ;
Selector        = "." IDENT
                | "." "(" Type ")"
                | "." "?" ;
Arrow_Call      = "->" IDENT Arguments ;
Index           = "[" Expr "]" ;
Slice           = "[" [ Expr ] ":" [ Expr ] "]" ;
Matrix_Index    = "[" Expr "," Expr "]" ;
Or_Branch       = "or_return" | "or_break" [ IDENT ] | "or_continue" [ IDENT ] ;

Arguments       = "(" [ Argument_List [ "," ] ] ")" ;
Argument_List   = Positional_Args [ "," Named_Args ] | Named_Args ;
Positional_Args = Expr { "," Expr } [ "," ".." Expr ] | ".." Expr ;
Named_Args      = IDENT "=" Expr { "," IDENT "=" Expr } ;

Operand         = IDENT
                | Literal
                | "context"
                | "---"
                | "(" Expr ")"
                | Compound_Lit
                | "#partial" Compound_Lit
                | Proc_Lit
                | Proc_Group
                | Asm_Template
                | Asm_Group
                | Type_Lit
                | Poly_Type
                | "typeid"
                | Directive_Value
                | Directive_Call ;

Literal         = INT_LIT | FLOAT_LIT | IMAG_LIT | RUNE_LIT | STRING_LIT ;

Directive_Value = "#file" | "#directory" | "#line" | "#procedure"
                | "#caller_location" | "#caller_expression" | "#branch_location" ;
Directive_Call  = ( "#assert" | "#panic" | "#config" | "#defined" | "#exists"
                  | "#load" | "#load_directory" | "#load_hash" | "#hash"
                  | "#location" | "#caller_expression" ) Arguments ;
```

An expression that ends with `or_return`, `or_break`, or `or_continue` must be in parentheses to be the operand of a unary or binary operator, or to be followed by a selector, call, index, or `^`. It can be the operand of `cast`, `transmute`, `auto_cast`, or `or_else` without them.

A procedure literal is not allowed as an expression statement, and `---` is only meaningful as the value of a variable declaration or assignment.

#### Compound literals

```txt
Compound_Lit = [ Literal_Type ] "{" [ Element { "," Element } [ "," ] ] "}" ;
Literal_Type = Type_Name [ Arguments ]
             | "(" Literal_Type ")"
             | Array_Type | Slice_Type | Dynamic_Array_Type | Fixed_Dynamic_Array_Type
             | Map_Type | Matrix_Type | Bit_Set_Type
             | Struct_Type | Union_Type | Enum_Type
             | Soa_Type | Simd_Type | Sparse_Array_Type ;
Element      = Expr | Range_Expr "=" Expr ;
```

A compound literal with a type must be in parentheses in restricted code (see [Semicolons](#semicolons)), where the `{` would begin a body. A compound literal without a type needs no parentheses there.

At the start of a statement, a `{` right after the first operand does not begin a compound literal and a `{` at the very start begins a block. For example, `T{…}`, `(T){…}`, and `{…}` cannot begin a statement, but `pkg.T{…}` and `T(x){…}` can. This also applies to the expression after `in` in the header of a `for` or `switch` statement.

### Types

```txt
Type                     = Type_Name [ Arguments ]
                         | "(" Expr ")"
                         | Poly_Type
                         | "typeid"
                         | Type_Lit ;

Type_Name                = IDENT [ "." IDENT ] ;
Poly_Type                = "$" IDENT [ "/" Type ] ;

Type_Lit                 = "distinct" Type
                         | "#type" Type
                         | Pointer_Type
                         | Multi_Pointer_Type
                         | Array_Type
                         | Slice_Type
                         | Dynamic_Array_Type
                         | Fixed_Dynamic_Array_Type
                         | Map_Type
                         | Matrix_Type
                         | Soa_Type
                         | Simd_Type
                         | Sparse_Array_Type
                         | Struct_Type
                         | Union_Type
                         | Enum_Type
                         | Bit_Set_Type
                         | Bit_Field_Type
                         | Proc_Type ;

Pointer_Type             = "^" Type ;
Multi_Pointer_Type       = "[" "^" "]" Type ;
Array_Type               = "[" ( Expr | "?" ) "]" Type ;
Slice_Type               = "[" "]" Type ;
Dynamic_Array_Type       = "[" "dynamic" "]" Type ;
Fixed_Dynamic_Array_Type = "[" "dynamic" ";" Expr "]" Type ;
Map_Type                 = "map" "[" Type "]" Type ;
Matrix_Type              = [ "#row_major" | "#column_major" ] "matrix" "[" Expr "," Expr "]" Type ;

Soa_Type                 = "#soa" ( Array_Type | Slice_Type | Dynamic_Array_Type
                                  | Fixed_Dynamic_Array_Type | Pointer_Type ) ;
Simd_Type                = "#simd" Array_Type ;
Sparse_Array_Type        = "#sparse" "[" Type "]" Type ;
```

A polymorphic name `$T` must not be `$_`.

#### Structs, unions, enums, and bit sets

```txt
Struct_Type         = "struct" [ "(" Poly_Param_List ")" ] { Struct_Directive }
                      [ Where_Clause ] "{" [ Struct_Field_List ] "}" ;
Struct_Field_List   = Struct_Field { "," Struct_Field } [ "," ]
                    | Type { "," Type } [ "," ] ;
Struct_Directive    = "#packed" | "#raw_union" | "#all_or_none" | "#simple"
                    | "#align" "(" Expr ")"
                    | "#min_field_align" "(" Expr ")"
                    | "#max_field_align" "(" Expr ")" ;
Struct_Field        = { Struct_Field_Prefix } Ident_List ":" Type [ STRING_LIT ] ;
Struct_Field_Prefix = "using" | "#subtype" | "#soa_split" ;

Union_Type          = "union" [ "(" Poly_Param_List ")" ] { Union_Directive }
                      [ Where_Clause ] "{" [ Type { "," Type } [ "," ] ] "}" ;
Union_Directive     = "#no_nil" | "#shared_nil" | "#align" "(" Expr ")" ;

Poly_Param_List     = Poly_Param { "," Poly_Param } [ "," ] ;
Poly_Param          = Param_Name { "," Param_Name } ":"
                      ( ( Type | "typeid" "/" Type ) [ "=" Expr ] | "=" Expr ) ;

Enum_Type           = "enum" [ Type ] "{" [ Enum_Field { "," Enum_Field } [ "," ] ] "}" ;
Enum_Field          = IDENT [ "=" Expr ] ;

Bit_Set_Type        = "bit_set" "[" ( Type | Or_Expr ( "..<" | "..=" ) Or_Expr ) [ ";" Type ] "]" ;

Bit_Field_Type      = "bit_field" Type "{" [ Bit_Field_Field { "," Bit_Field_Field } [ "," ] ] "}" ;
Bit_Field_Field     = IDENT ":" Type "|" Expr [ STRING_LIT ] ;

Where_Clause        = "where" Expr { "," Expr } ;
```

Each struct or union directive, and each field prefix, must not appear more than once. `#raw_union` and `#all_or_none` must not be used together. `#no_nil` and `#shared_nil` must not be used together. The parameters of a struct or union either all start with `$` or none do. `using` must only be applied to a single field name.

#### Procedures

```txt
Proc_Type          = "proc" [ Calling_Convention ] "(" [ Param_List ] ")" [ Results ] ;
Proc_Lit           = Proc_Type ( { Proc_Tag } "---" | [ Where_Clause ] { Proc_Tag } Block ) ;
Proc_Group         = "proc" "{" Proc_Group_Elem { "," Proc_Group_Elem } [ "," ] "}" ;
Proc_Group_Elem    = Expr [ "where" Expr ] ;

Calling_Convention = STRING_LIT ;

Proc_Tag           = "#optional_ok" | "#optional_allocator_error"
                   | "#bounds_check" | "#no_bounds_check"
                   | "#type_assert" | "#no_type_assert" ;

Param_List         = First_Named_Param { "," Named_Param } [ "," ]
                   | Unnamed_Param { "," Unnamed_Param } [ "," ] ;
First_Named_Param  = { Param_Prefix } Param_Name { "," { Param_Prefix } Param_Name } ":" Param_Value ;
Named_Param        = { Param_Prefix } Param_Name { "," Param_Name } ":" Param_Value ;
Param_Value        = Param_Type [ "=" Expr ] | "=" Expr ;
Unnamed_Param      = { Param_Prefix } Param_Type ;
Param_Name         = [ "$" ] IDENT ;
Param_Type         = [ ".." ] Type | "typeid" "/" Type ;
Param_Prefix       = "using" | "#no_alias" | "#no_capture" | "#c_vararg" | "#const"
                   | "#any_int" | "#by_ptr" | "#no_broadcast" ;

Results            = "->" ( "!" | Type | "(" [ Result_List ] ")" ) ;
Result_List        = Named_Result { "," Named_Result } [ "," ]
                   | Type { "," Type } [ "," ] ;
Named_Result       = Ident_List ":" ( Type [ "=" Expr ] | "=" Expr ) ;
```

The calling convention is a string with one of the values `"odin"`, `"contextless"`, `"c"`, `"cdecl"`, `"std"`, `"stdcall"`, `"fast"`, `"fastcall"`, `"none"`, `"naked"`, `"win64"`, `"sysv"`, `"system"`, `"vectorcall"`, `"com"`, `"preserve/none"`, `"preserve/most"`, or `"preserve/all"`.

In a parameter list:

- The names of one parameter group either all start with `$` or none do.
- A default value (`= Expr`) must only be given to a single name.
- A variadic parameter (`..T`) has a single name, and every parameter after it must have a default value.
- `typeid/T` is only allowed for a parameter whose name starts with `$`.
- Each prefix must not appear more than once, and `using` must only be applied to a single name. `using` is only allowed in a file with the tag `#+feature using-stmt`.
- In the first group of names, each name is allowed to have its own prefixes. The prefixes of the first name apply to the whole group.

Each procedure tag must not appear more than once. `#bounds_check` and `#no_bounds_check` (or `#type_assert` and `#no_type_assert`) must not be used together.

### Inline assembly

Inline `asm` templates are only accepted when the target architecture is amd64, i386, arm64, or riscv64.

```txt
Asm_Group          = "asm" "{" Asm_Group_Elem { "," Asm_Group_Elem } [ "," ] "}" ;
Asm_Group_Elem     = Expr [ "where" Expr ] ;

Asm_Template       = "asm" "(" [ Asm_Param_List ] ")" [ Results ]
                     [ "[" [ Asm_Spec_Item { "," Asm_Spec_Item } [ "," ] ] "]" ]
                     "{" { Asm_Instruction } "}" ;

Asm_Param_List     = Asm_Param { "," Asm_Param } [ "," ]
                   | Unnamed_Param { "," Unnamed_Param } [ "," ] ;
Asm_Param          = { Param_Prefix } Param_Name { "," Param_Name } ":" Param_Type ;

Asm_Spec_Item      = Asm_Spec
                   | "#volatile" | "#align_stack" | "#pure"
                   | ( "#clobber" | "#preserve" ) Asm_Operand ;
Asm_Spec           = IDENT ( "->" IDENT [ "=" Asm_Spec_Value ]
                           | ":" Type [ "=" Asm_Spec_Value ]
                           | "=" Asm_Spec_Value )
                     { "#" IDENT } ;
Asm_Spec_Value     = IDENT | Asm_Register ;

Asm_Instruction    = ";"
                   | Asm_Mnemonic ";"
                   | Asm_Mnemonic Asm_Mem_Operand { "," Asm_Mem_Operand } [ ";" ]
                   | "#" IDENT ";"
                   | "#" IDENT Asm_Mem_Operand { "," Asm_Mem_Operand } [ ";" ]
                   | "." IDENT ":" ;
Asm_Mnemonic       = IDENT | /* any keyword */ ;

Asm_Mem_Operand    = Asm_Operand
                   | ( IDENT | Asm_Register ) ( "*" | "<<" | ">>" ) Asm_Operand
                   | [ "#pre" | "#post" ] Asm_Memory
                   | Asm_Register_Group ;

Asm_Operand        = "." IDENT
                   | ( IDENT [ "." IDENT ] | Asm_Register ) [ "[" Asm_Operand "]" ]
                   | INT_LIT | FLOAT_LIT | RUNE_LIT
                   | ( "+" | "-" | "~" ) Asm_Operand
                   | "(" Expr ")" ;
Asm_Register       = "%" IDENT [ "." IDENT ] ;

Asm_Memory         = "[" [ Asm_Operand ":" ] Asm_Term { ( "+" | "-" ) Asm_Term } "]" [ ":" Type ] ;
Asm_Term           = Asm_Operand [ ( "*" | "<<" | ">>" ) Asm_Operand ] ;
Asm_Register_Group = "{" Asm_Operand ( ( "..<" | "..=" ) Asm_Operand [ "," ]
                                     | { "," Asm_Operand } [ "," ] ) "}" [ ":" Type ] ;
```

An instruction without operands ends with a `;`. The `;` is allowed to be left out before the closing `}` or before a token on a later line. A mnemonic that is a keyword only takes operands that start on the same line as the mnemonic, because no semicolon is inserted after most keywords.

## Accepted with a warning

The compiler still accepts these older forms, with a warning:

- `#align N`, `#min_field_align N`, and `#max_field_align N` without parentheses.
- `#field_align(N)` and `#field_align N`. Both are now written `#min_field_align(N)`.
