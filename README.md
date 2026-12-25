# Can you beat Santa? Three boss fights, made by 100, 10 and 1 agents

Claude Opus 5.6 got the same prompt three times, and one hour each time: make a soulslike boss fight against Santa Claus that runs in a web browser. Once a hundred agents built the game together, once ten, and once just one. This is the code of all three games, the way it stood when the hour was over.

**[Play all three, and see them side by side](https://imaginativeprompting.com/santa/)**

The video about it: [Watch it on YouTube](https://www.youtube.com/watch?v=sP_5IYKaXl0).

An agent is the AI working on its own: it writes the code, runs the game, looks at it, and fixes what's wrong. Every agent here was a separate Claude Opus 5.6 at its highest effort setting, max. The hundred and the ten shared one folder and one group chat, and decided themselves who does what. Everything in the games is made in code: models, movement, light, textures, sound, music, and Santa's voice.

| | [The Longest Night](100-agents-the-longest-night/) | [Old Nick](10-agents-old-nick/) | [Coal](1-agent-coal/) |
|---|---|---|---|
| Agents | **100** | **10** | **1** |
| Messages they sent each other | 2,512 | 188 | – |
| Times they opened the game, or a piece of it, in a browser to check it | 1,103 | 1,241 | 108 |
| Files of their own code | 240 | 44 | 11 |
| Kilobytes of it | 4,544 | 916 | 202 |
| Phases of the fight | 2 | 3 | 2 |
| Would have cost on the API, about | $1,800 | $150 | $15 |

It ran on a subscription plan, so nobody paid those prices.

## Play on your own computer

You need a computer with a keyboard and mouse, or a controller, and a current desktop browser. The games are heavy: the more graphics power, the better. The games load nothing from the internet, but their files have to come from a small web server, because browsers don't start games like these from a double click. `play.py` is one, and all it needs is Python 3.

```sh
git clone https://github.com/Imaginative-Prompting/santa-boss-fights.git
cd santa-boss-fights
python3 play.py
```

On Windows the last line is `py play.py`. Then open one of these:

- The Longest Night: <http://localhost:8000/100-agents-the-longest-night/>
- Old Nick: <http://localhost:8000/10-agents-old-nick/>
- Coal: <http://localhost:8000/1-agent-coal/>

Too hard? Every game has a practice mode in its menu, where you can't die.

In The Longest Night, every real win gives you a present to open. There are different ones, and which one you get depends on how you fought. If you want to be surprised, play before you read the code.

### Controls

|  | The Longest Night | Old Nick | Coal | Controller |
| --- | --- | --- | --- | --- |
| Move | W A S D | W A S D | W A S D | Left stick |
| Look around | Mouse | Mouse | Mouse | Right stick |
| Attack | Left click | Left click | Left click | RB |
| Heavy attack | F | Right click | E | RT |
| Guard, or deflect at the last moment | Right click | Q | Right click | LB |
| Dodge | Space | Space | Space | B |
| Heal | R | R | R | X |
| Lock on to him | Q | Tab | Q | Right stick, pressed |
| Run | Shift | Shift | Shift | Hold B |
| Burst of light from the lantern | – | F | – | LT |
| Pause | Esc | Esc | Esc | Menu |

The controller column uses the names on an Xbox controller. Every game shows its controls in its menu, too.

## The prompt

[PROMPT.txt](PROMPT.txt) is the whole prompt, word for word, the way agent 7 of the ten got it. Only one sentence was different for the others: how many there are, and which one is reading. The one agent read "There is 1 of you on this game, and you are session 1."

Two commands in it were ours, and they aren't in here: `team` was the group chat and the list of who has claimed what, and `shot` opened the game in a hidden browser and took pictures of it.

## What's in here, and what isn't

- **The games are complete and unchanged.** Every file is the one the agents left. Old Nick and The Longest Night bring their own README.
- **Notes:** Coal has all of its own. From the two big teams we took the documents they planned with. From the hundred there's also the orchestra (`100-agents-the-longest-night/notes/music/`): every instrument, the choir, the mixer and the whole score, all in code. And there's the sculpting (`100-agents-the-longest-night/notes/sculpt/`): the code that shapes Santa, the knight and a few other figures. We only added what we had read from start to finish, and hundreds of other scripts and notes stayed out. So some documents and comments mention files you won't find here. The games don't need them.
- **Not in here:** the group chats.

We started all three from this folder with `play.py`, in Chromium on a Mac and in Chrome on a Windows PC with a strong graphics card, and got from the menu into the fight in each one. We haven't tried Firefox or Safari. We also made two things again from the code in here: one of the short pieces of music, which needs Node.js and ffmpeg, and Santa's hat, which only needs Node.js.

## License

The games' own code, models, sounds and words are under the [MIT license](LICENSE). The libraries and typefaces in them belong to other people and keep their own licenses: see [THIRD-PARTY.md](THIRD-PARTY.md).
